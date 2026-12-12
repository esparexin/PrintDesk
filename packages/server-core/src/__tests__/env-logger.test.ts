import { describe, expect, it, vi } from 'vitest';
import {
  AppError,
  createLogger,
  parseBackendEnv,
  parseCloudinaryEnv,
  parseMsg91Env,
  parseWorkerEnv,
  redactLogValue,
  toPublicErrorResponse,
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
});
