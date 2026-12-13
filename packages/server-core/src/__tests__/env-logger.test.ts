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
  parseMsg91Env,
  parseS3Env,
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
    expect(backend.malwareScannerProvider).toBe('none');
    expect(backend.mongoDbName).toBe('printdesk_prod');

    const worker = parseWorkerEnv(validBaseEnv);
    expect(worker.mongoDbName).toBe('printdesk_prod');
    expect(worker.malwareScannerProvider).toBe('none');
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

    const s3DevEnv = parseS3Env({
      AWS_REGION: 'ap-south-1',
      S3_BUCKET_NAME: 'printdesk-private-storage',
      S3_PREFIX: 'printdesk/development',
      AWS_ACCESS_KEY_ID: 'key-fixture',
      AWS_SECRET_ACCESS_KEY: 'secret-fixture',
    });
    expect(s3DevEnv.prefix).toBe('printdesk/development');

    const s3RoleEnv = parseS3Env({
      AWS_REGION: 'ap-south-1',
      S3_BUCKET_NAME: 'printdesk-private-storage',
      S3_PREFIX: 'printdesk/production',
    });
    expect(s3RoleEnv.accessKeyId).toBeUndefined();
    expect(s3RoleEnv.prefix).toBe('printdesk/production');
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

    expect(() => parseS3Env({})).toThrowError(AppError);
    expect(() =>
      parseS3Env({
        AWS_REGION: 'ap-south-1',
        S3_BUCKET_NAME: 'printdesk-private-storage',
        S3_PREFIX: '../escape',
      }),
    ).toThrowError(AppError);
    expect(() =>
      parseS3Env({
        AWS_REGION: 'ap-south-1',
        S3_BUCKET_NAME: 'printdesk-private-storage',
        S3_PREFIX: 'printdesk/branding',
      }),
    ).toThrowError(AppError);
    expect(() =>
      parseS3Env({
        AWS_REGION: 'ap-south-1',
        S3_BUCKET_NAME: 'printdesk-private-storage',
        S3_PREFIX: 'printdesk/development',
        AWS_ACCESS_KEY_ID: 'key-only-conflict',
      }),
    ).toThrowError(AppError);
    expect(() =>
      parseS3Env({
        AWS_REGION: 'ap-south-1',
        S3_BUCKET_NAME: 'printdesk-private-storage',
        S3_PREFIX: 'printdesk/development',
        AWS_SECRET_ACCESS_KEY: 'secret-only-conflict',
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
    const syntheticKeyId = ['AK', 'IAEXAMPLE000000001'].join('');
    const redacted = redactLogValue({
      mongoUri: sampleUri,
      authkey: 'fixture-msg91-key',
      accessKeyId: syntheticKeyId,
      secretAccessKey: 'fixture-s3-secret',
      otp: '123456',
      signedAsset:
        'https://private-bucket.s3.ap-south-1.amazonaws.com/printdesk/development/doc.pdf?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=deadbeef&X-Amz-Credential=abc',
      rawMessage: `Failed with ${syntheticKeyId} on S3`,
      safe: 'order-1',
    }) as Record<string, unknown>;

    expect(redacted['mongoUri']).toBe('[REDACTED]');
    expect(redacted['authkey']).toBe('[REDACTED]');
    expect(redacted['accessKeyId']).toBe('[REDACTED]');
    expect(redacted['secretAccessKey']).toBe('[REDACTED]');
    expect(redacted['otp']).toBe('[REDACTED]');
    expect(redacted['signedAsset']).toBe('[REDACTED]');
    expect(String(redacted['rawMessage'])).not.toContain(syntheticKeyId);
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
    const origPrefix = process.env['S3_PREFIX'];

    afterEach(() => {
      process.env['NODE_ENV'] = origNodeEnv;
      if (origPort === undefined) delete process.env['BACKEND_PORT'];
      else process.env['BACKEND_PORT'] = origPort;
      if (origPrefix === undefined) delete process.env['S3_PREFIX'];
      else process.env['S3_PREFIX'] = origPrefix;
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
          'BACKEND_PORT=4000\nS3_PREFIX=printdesk/development\n',
        );

        expect(loadRootEnv(backendDir)).toBeNull();

        process.env['NODE_ENV'] = 'development';
        process.env['BACKEND_PORT'] = '9999';
        delete process.env['S3_PREFIX'];

        const loadedPath = loadRootEnv(backendDir);
        expect(loadedPath).toBe(path.join(tmpRoot, '.env'));
        expect(process.env['BACKEND_PORT']).toBe('9999');
        expect(process.env['S3_PREFIX']).toBe('printdesk/development');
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
