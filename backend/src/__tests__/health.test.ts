import http from 'node:http';
import { PassThrough } from 'node:stream';
import type { Socket } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildBackendHealth,
  buildBackendReadiness,
  createApp,
  startBackendServer,
} from '../index.js';

interface TestResponse {
  status: number;
  headers: http.OutgoingHttpHeaders;
  json: () => unknown;
}

async function invokeApp(
  app: ReturnType<typeof createApp>,
  method: string,
  url: string,
  headers: Record<string, string> = {},
): Promise<TestResponse> {
  const socket = new PassThrough() as unknown as Socket;
  const req = new http.IncomingMessage(socket);
  req.method = method;
  req.url = url;
  req.headers = headers;

  const res = new http.ServerResponse(req);
  const chunks: Buffer[] = [];
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  res.write = ((chunk: unknown, ...rest: unknown[]) => {
    if (chunk !== undefined) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return (origWrite as (...args: unknown[]) => boolean)(chunk, ...rest);
  }) as typeof res.write;

  await new Promise<void>((resolve) => {
    res.end = ((chunk?: unknown, ...rest: unknown[]) => {
      if (chunk !== undefined && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const result = (origEnd as (...args: unknown[]) => typeof res)(chunk, ...rest);
      resolve();
      return result;
    }) as typeof res.end;

    app(req, res);
    req.push(null);
  });

  return {
    status: res.statusCode,
    headers: res.getHeaders(),
    json: () => JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown,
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
      origin: 'https://shop.printdesk.example',
    });
    expect(liveRes.status).toBe(200);
    expect(liveRes.headers['access-control-allow-origin']).toBe('https://shop.printdesk.example');
    expect(liveRes.headers['x-content-type-options']).toBe('nosniff');
    expect(liveRes.headers['x-request-id']).toBeTruthy();

    const notReadyRes = await invokeApp(app, 'GET', '/health/ready');
    expect(notReadyRes.status).toBe(503);

    const notFoundRes = await invokeApp(app, 'GET', '/unknown-route');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.json()).toMatchObject({ code: 'NOT_FOUND' });

    const blockedCors = await invokeApp(app, 'GET', '/health', {
      origin: 'https://evil.example',
    });
    expect(blockedCors.status).toBe(403);
    expect(blockedCors.json()).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('executes predictable startup and graceful shutdown', async () => {
    const connectSpy = vi.fn().mockResolvedValue(undefined);
    const disconnectSpy = vi.fn().mockResolvedValue(undefined);

    const running = await startBackendServer(
      {
        NODE_ENV: 'test',
        LOG_LEVEL: 'error',
        BACKEND_PORT: '45991',
        FRONTEND_ORIGIN: 'https://shop.printdesk.example',
        MONGODB_URI: 'mongodb://127.0.0.1:27017',
        MONGODB_DB_NAME: 'printdesk_backend_test',
      },
      false,
      { connect: connectSpy, disconnect: disconnectSpy },
    );

    expect(running.server.listening).toBe(true);
    expect(connectSpy).toHaveBeenCalledWith(
      expect.objectContaining({ dbName: 'printdesk_backend_test', nodeEnv: 'test' }),
    );
    await running.shutdown('SIGTERM');
    expect(running.server.listening).toBe(false);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });
});
