import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildBackendHealth,
  buildBackendReadiness,
  createApp,
  startBackendServer,
} from '../index.js';
import { invokeApp } from './httpHelper.js';

function makeBackendTestEnv(port: string) {
  return {
    NODE_ENV: 'test',
    LOG_LEVEL: 'error',
    BACKEND_PORT: port,
    FRONTEND_ORIGIN: 'https://shop.printdesk.example',
    MONGODB_URI: 'mongodb://127.0.0.1:27017',
    MONGODB_DB_NAME: 'printdesk_backend_test',
    SESSION_SECRET: 'test_session_secret_at_least_32_characters_long',
    MSG91_AUTH_KEY: 'test-msg91-key',
    MSG91_EMAIL_TEMPLATE_ID: 'otp-template',
    MSG91_SENDER_EMAIL: 'noreply@printdesk.example',
    MSG91_EMAIL_DOMAIN: 'printdesk.example',
  };
}

describe('backend infrastructure', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds health and readiness payloads reflecting MongoDB state', () => {
    const health = buildBackendHealth();
    expect(health.status).toBe('ok');
    expect(health.service).toBe('backend');

    expect(buildBackendReadiness(false)).toMatchObject({
      status: 'not_ready',
      checks: { database: 'down' },
    });

    expect(buildBackendReadiness(true)).toMatchObject({
      status: 'ready',
      checks: { database: 'up' },
    });
  });

  it('serves health, readiness, CORS allowlist, security headers, and sanitized errors', async () => {
    const app = createApp({ allowedOrigins: ['https://shop.printdesk.example'] });
    expect(app.get('x-powered-by')).toBe(false);

    const liveRes = await invokeApp(app, 'GET', '/health', {
      headers: { origin: 'https://shop.printdesk.example' },
    });
    expect(liveRes.status).toBe(200);
    expect(liveRes.headers['access-control-allow-origin']).toBe('https://shop.printdesk.example');
    expect(liveRes.headers['cross-origin-resource-policy']).toBe('same-site');
    expect(liveRes.headers['x-content-type-options']).toBe('nosniff');
    expect(liveRes.headers['x-request-id']).toBeTruthy();

    const notReadyRes = await invokeApp(app, 'GET', '/health/ready');
    expect(notReadyRes.status).toBe(503);

    const notFoundRes = await invokeApp(app, 'GET', '/unknown-route');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.json()).toMatchObject({ code: 'NOT_FOUND' });

    const blockedCors = await invokeApp(app, 'GET', '/health', {
      headers: { origin: 'https://evil.example' },
    });
    expect(blockedCors.status).toBe(403);
    expect(blockedCors.json()).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('executes predictable startup and graceful shutdown', async () => {
    const connectSpy = vi.fn().mockResolvedValue(undefined);
    const disconnectSpy = vi.fn().mockResolvedValue(undefined);

    const running = await startBackendServer(makeBackendTestEnv('45991'), false, {
      connect: connectSpy,
      disconnect: disconnectSpy,
    });

    expect(running.server.listening).toBe(true);
    expect(running.server.keepAliveTimeout).toBe(65_000);
    expect(connectSpy).toHaveBeenCalledWith(
      expect.objectContaining({ dbName: 'printdesk_backend_test', nodeEnv: 'test' }),
    );
    await running.shutdown('SIGTERM');
    expect(running.server.listening).toBe(false);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });

  it('starts HTTP server immediately and retries MongoDB in background when initial connect fails', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let dbReady = false;
    const connectSpy = vi
      .fn()
      .mockRejectedValueOnce(new Error('Atlas unreachable'))
      .mockImplementationOnce(async () => {
        dbReady = true;
        return {} as never;
      });
    const disconnectSpy = vi.fn().mockResolvedValue(undefined);

    const running = await startBackendServer(makeBackendTestEnv('45992'), false, {
      connect: connectSpy,
      disconnect: disconnectSpy,
      isReady: () => dbReady,
    });

    expect(running.server.listening).toBe(true);
    expect(dbReady).toBe(false);
    expect(connectSpy).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(connectSpy).toHaveBeenCalledTimes(2);
    expect(dbReady).toBe(true);

    await running.shutdown('SIGTERM');
    expect(running.server.listening).toBe(false);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('fails closed with CORS-preserving 503 on API routes when database dependency is not ready', async () => {
    const app = createApp({
      allowedOrigins: ['https://shop.printdesk.example'],
      isDependencyReady: () => false,
    });
    expect((await invokeApp(app, 'GET', '/health')).status).toBe(200);
    const apiRes = await invokeApp(app, 'GET', '/api/v1/auth/me', {
      headers: { origin: 'https://shop.printdesk.example' },
    });
    expect(apiRes.status).toBe(503);
    expect(apiRes.headers['access-control-allow-origin']).toBe('https://shop.printdesk.example');
    expect(apiRes.json()).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });
});
