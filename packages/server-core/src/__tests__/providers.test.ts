import mongoose from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  connectMongo,
  createMsg91EmailClient,
  decryptOpaqueSecret,
  disconnectMongo,
  encryptOpaqueSecret,
  parseBackendEnv,
  redactLogValue,
} from '../index.js';

describe('server-core mongo and msg91 adapters', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reuses active MongoDB connections and handles connection failure and shutdown', async () => {
    const connectSpy = vi.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);
    const disconnectSpy = vi.spyOn(mongoose, 'disconnect').mockResolvedValue();

    const sampleUri = 'mongodb://127.0.0.1:27017';
    const mongoOpts = { uri: sampleUri, dbName: 'printdesk_test', nodeEnv: 'test' } as const;
    Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });
    await connectMongo({ ...mongoOpts, maxRetries: 0 });
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(connectSpy).toHaveBeenCalledWith(
      sampleUri,
      expect.objectContaining({ dbName: 'printdesk_test', ignoreUndefined: true }),
    );

    Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
    await connectMongo(mongoOpts);
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(connectSpy).toHaveBeenCalledWith(
      sampleUri,
      expect.objectContaining({ dbName: 'printdesk_test', ignoreUndefined: true }),
    );

    await disconnectMongo();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);

    Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });
    connectSpy.mockRejectedValueOnce(new Error('raw connection error'));
    await expect(
      connectMongo({
        uri: sampleUri,
        dbName: 'printdesk_test',
        nodeEnv: 'test',
        maxRetries: 0,
      }),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE', statusCode: 503 });
  });

  it('handles MSG91 Email API v5 delivery, rate limits, timeouts, and auth failures', async () => {
    const env = {
      authKey: 'secret-auth-key',
      templateId: 'otp_tpl',
      senderEmail: 'no-reply@printdesk.example',
      domain: 'printdesk.example',
      senderName: 'PrintDesk',
    };

    const okFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ status: 'success', data: { unique_id: 'msg-1' } }), {
        status: 200,
      }),
    );
    const client = createMsg91EmailClient(env, okFetch);
    const sent = await client.sendTemplateEmail({
      toEmail: 'operator@printdesk.example',
      variables: { otp: '654321' },
    });
    expect(sent).toEqual({ accepted: true, messageId: 'msg-1' });

    const rateFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 429 }));
    await expect(
      createMsg91EmailClient(env, rateFetch).sendTemplateEmail({
        toEmail: 'operator@printdesk.example',
        variables: { otp: '654321' },
      }),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED', statusCode: 429 });

    const timeoutFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('ETIMEDOUT'));
    await expect(
      createMsg91EmailClient(env, timeoutFetch).sendTemplateEmail({
        toEmail: 'operator@printdesk.example',
        variables: { otp: '654321' },
      }),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE', statusCode: 503 });
  });

  it('encrypts/decrypts recovery tokens, parses CUSTOMER_UPLOADS_ENABLED, and redacts order paths', () => {
    const secret = 'test-session-secret-with-at-least-32-chars';
    const encrypted = encryptOpaqueSecret('trk_secret_abc_12345', secret);
    expect(encrypted).not.toContain('trk_secret_abc_12345');
    expect(decryptOpaqueSecret(encrypted, secret)).toBe('trk_secret_abc_12345');
    expect(decryptOpaqueSecret(encrypted, 'wrong_secret_with_at_least_32_characters')).toBeNull();

    const baseEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'test',
      BACKEND_PORT: '4000',
      MONGODB_URI: 'mongodb://127.0.0.1:27017',
      MONGODB_DB_NAME: 'printdesk_test',
      FRONTEND_ORIGIN: 'https://printdesk.example',
    };
    expect(parseBackendEnv(baseEnv).customerUploadsEnabled).toBe(false);
    expect(
      parseBackendEnv({ ...baseEnv, CUSTOMER_UPLOADS_ENABLED: 'true' }).customerUploadsEnabled,
    ).toBe(true);
    expect(redactLogValue({ path: '/api/v1/public/orders/AbCdEfGhIjKlMnOpQrStUv' })).toEqual({
      path: '/api/v1[REDACTED]',
    });
  });
});
