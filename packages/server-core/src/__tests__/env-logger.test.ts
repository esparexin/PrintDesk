import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AppError,
  createLogger,
  generateNumericOtp,
  generateOpaqueToken,
  hashOpaqueToken,
  hashWithSecret,
  loadRootEnv,
  parseAuthEnv,
  parseBackendEnv,
  parseCloudinaryEnv,
  parseMsg91Env,
  parseWorkerEnv,
  redactLogValue,
  toPublicErrorResponse,
  verifyHmacHash,
} from '../index.js';

describe('server-core env and logging', () => {
  const sampleUri = ['mongodb+srv://', 'user', ':', 'fixture', '@cluster.example.invalid'].join('');
  const validBaseEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    LOG_LEVEL: 'warn',
    BACKEND_PORT: '8080',
    FRONTEND_ORIGIN: 'https://app.printdesk.example,https://admin.printdesk.example',
    TRUST_PROXY: '1',
    MONGODB_URI: sampleUri,
    MONGODB_DB_NAME: 'printdesk_prod',
  };

  it('parses valid backend and worker configurations without hardcoded dbName', () => {
    const backend = parseBackendEnv(validBaseEnv);
    expect(backend.port).toBe(8080);
    expect(backend.frontendOrigins).toEqual([
      'https://app.printdesk.example',
      'https://admin.printdesk.example',
    ]);
    expect(backend.trustProxy).toBe(true);
    expect(backend.mongoDbName).toBe('printdesk_prod');

    const worker = parseWorkerEnv(validBaseEnv);
    expect(worker.mongoDbName).toBe('printdesk_prod');
    expect(worker.concurrency).toBe(2);
    expect(worker.pollIntervalMs).toBe(5000);

    const renderFallback = parseBackendEnv({
      ...validBaseEnv,
      BACKEND_PORT: '',
      PORT: '10000',
      LOG_LEVEL: '',
    });
    expect(renderFallback.port).toBe(10000);
    expect(renderFallback.logLevel).toBe('info');

    const cloudEnv = parseCloudinaryEnv({
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: 'key',
      CLOUDINARY_API_SECRET: 'secret',
      CLOUDINARY_FOLDER: 'printdesk',
    });
    expect(cloudEnv.folder).toBe('printdesk');
  });

  it('rejects missing or invalid configurations with sanitized errors', () => {
    const missingDbName = { ...validBaseEnv, MONGODB_DB_NAME: '' };
    expect(() => parseBackendEnv(missingDbName)).toThrowError(AppError);

    try {
      parseBackendEnv({ ...validBaseEnv, MONGODB_URI: 'invalid-uri', MONGODB_DB_NAME: undefined });
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      const pub = toPublicErrorResponse(err, 'req-123');
      expect(pub.statusCode).toBe(500);
      expect(pub.body).toEqual({
        code: 'INTERNAL_ERROR',
        message: 'Server configuration error',
        requestId: 'req-123',
      });
    }

    expect(() => parseCloudinaryEnv({})).toThrowError(AppError);
    expect(() =>
      parseCloudinaryEnv({
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: 'secret',
        CLOUDINARY_FOLDER: '../escape',
      }),
    ).toThrowError(AppError);
    expect(() =>
      parseMsg91Env({
        MSG91_AUTH_KEY: 'key',
        MSG91_EMAIL_TEMPLATE_ID: 'tpl',
        MSG91_SENDER_EMAIL: 'not-an-email',
        MSG91_EMAIL_DOMAIN: 'example.com',
      }),
    ).toThrowError(AppError);
  });

  it('redacts credentials, connection URIs, signed URLs, and PII in logs', () => {
    const redacted = redactLogValue({
      mongoUri: sampleUri,
      authkey: 'fixture-msg91-key',
      api_secret: 'fixture-cloud-secret',
      otp: '123456',
      signedAsset: 'https://res.cloudinary.com/demo/image/authenticated/s--abc--/v1/doc.pdf',
      safe: 'order-1',
    }) as Record<string, unknown>;

    expect(redacted['mongoUri']).toBe('[REDACTED]');
    expect(redacted['authkey']).toBe('[REDACTED]');
    expect(redacted['api_secret']).toBe('[REDACTED]');
    expect(redacted['otp']).toBe('[REDACTED]');
    expect(redacted['signedAsset']).toBe('[REDACTED]');
    expect(redacted['safe']).toBe('order-1');

    let written = '';
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      written += String(chunk);
      return true;
    });
    createLogger('backend', 'info').info('connected', {
      uri: sampleUri,
    });
    spy.mockRestore();
    expect(written).toContain('[REDACTED]');
    expect(written).not.toContain('fixture');
  });

  describe('root .env loading', () => {
    const origNodeEnv = process.env['NODE_ENV'];
    const origPort = process.env['BACKEND_PORT'];
    const origFolder = process.env['CLOUDINARY_FOLDER'];

    afterEach(() => {
      process.env['NODE_ENV'] = origNodeEnv;
      if (origPort === undefined) delete process.env['BACKEND_PORT'];
      else process.env['BACKEND_PORT'] = origPort;
      if (origFolder === undefined) delete process.env['CLOUDINARY_FOLDER'];
      else process.env['CLOUDINARY_FOLDER'] = origFolder;
    });

    it('loads root .env in development without overwriting pre-set env vars and skips in test/prod', () => {
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'printdesk-env-'));
      try {
        const backendDir = path.join(tmpRoot, 'backend');
        fs.mkdirSync(backendDir, { recursive: true });
        fs.writeFileSync(
          path.join(tmpRoot, 'package.json'),
          JSON.stringify({ workspaces: ['backend'] }),
        );
        fs.writeFileSync(
          path.join(tmpRoot, '.env'),
          'BACKEND_PORT=4000\nCLOUDINARY_FOLDER=printdesk\n',
        );

        expect(loadRootEnv(backendDir)).toBeNull();

        process.env['NODE_ENV'] = 'development';
        process.env['BACKEND_PORT'] = '9999';
        delete process.env['CLOUDINARY_FOLDER'];

        const loadedPath = loadRootEnv(backendDir);
        expect(loadedPath).toBe(path.join(tmpRoot, '.env'));
        expect(process.env['BACKEND_PORT']).toBe('9999');
        expect(process.env['CLOUDINARY_FOLDER']).toBe('printdesk');
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    });
  });

  it('validates auth env policy and cryptographic helpers', () => {
    expect(() => parseAuthEnv({ SESSION_SECRET: 'short' })).toThrowError(AppError);

    const devAuth = parseAuthEnv({
      NODE_ENV: 'development',
      SESSION_SECRET: 'test-session-secret-with-at-least-32-chars',
    });
    expect(devAuth.otpLength).toBe(6);
    expect(devAuth.sessionTtlDays).toBe(7);
    expect(devAuth.cookieSameSite).toBe('lax');
    expect(devAuth.cookieSecure).toBe(false);

    const prodAuth = parseAuthEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: 'test-session-secret-with-at-least-32-chars',
    });
    expect(prodAuth.cookieSameSite).toBe('none');
    expect(prodAuth.cookieSecure).toBe(true);

    const otp = generateNumericOtp(6);
    expect(otp).toMatch(/^\d{6}$/);
    const digest = hashWithSecret(otp, devAuth.sessionSecret);
    expect(verifyHmacHash(otp, digest, devAuth.sessionSecret)).toBe(true);
    expect(verifyHmacHash('000000', digest, devAuth.sessionSecret)).toBe(false);

    const tok = generateOpaqueToken();
    expect(hashOpaqueToken(tok)).toHaveLength(64);
  });
});
