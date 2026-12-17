import express from 'express';
import { LogoutResponseSchema } from '@printdesk/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { sendValidatedJson } from '../controllers/http.js';
import { createErrorHandler } from '../middleware/errorHandler.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { createSecurityMiddleware } from '../middleware/security.js';
import { invokeApp } from './httpHelper.js';

describe('Phase 10.6 production security, rate-limit Retry-After, and error sanitization', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('bounds rate-limit buckets, sets Retry-After on 429, and recovers after window expiry', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-06-01T10:00:00.000Z'));
      const app = express();
      app.set('trust proxy', 1);
      app.use(createSecurityMiddleware());
      app.get(
        '/limited',
        createRateLimiter({ keyPrefix: 'test', windowMs: 10_000, maxRequests: 2, maxBuckets: 2 }),
        (_req, res) => {
          res.status(200).json({ ok: true });
        },
      );
      app.use(createErrorHandler());

      const r1 = await invokeApp(app, 'GET', '/limited', {
        headers: { 'x-forwarded-for': '203.0.113.10' },
      });
      const r2 = await invokeApp(app, 'GET', '/limited', {
        headers: { 'x-forwarded-for': '203.0.113.10' },
      });
      const blocked = await invokeApp(app, 'GET', '/limited', {
        headers: { 'x-forwarded-for': '203.0.113.10' },
      });
      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(blocked.status).toBe(429);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThanOrEqual(1);
      expect(blocked.json<{ code: string; retryAfterSeconds?: number }>()).toMatchObject({
        code: 'RATE_LIMITED',
        retryAfterSeconds: expect.any(Number),
      });

      // Unique IP churn triggers oldest-key eviction cleanly without exceeding maxBuckets
      await invokeApp(app, 'GET', '/limited', { headers: { 'x-forwarded-for': '203.0.113.11' } });
      await invokeApp(app, 'GET', '/limited', { headers: { 'x-forwarded-for': '203.0.113.12' } });

      vi.advanceTimersByTime(10_500);
      const recovered = await invokeApp(app, 'GET', '/limited', {
        headers: { 'x-forwarded-for': '203.0.113.10' },
      });
      expect(recovered.status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never leaks internal error messages, storage keys, or secrets from unhandled errors', async () => {
    const app = express();
    app.use(createSecurityMiddleware());
    app.get('/boom', () => {
      throw new Error('Database timeout at cluster-primary; object bucket/staging/key missing');
    });
    app.use(createErrorHandler());

    const res = await invokeApp(app, 'GET', '/boom');
    expect(res.status).toBe(500);
    const body = res.json<{ code: string; message: string; requestId?: string }>();
    expect(body.code).toBe('INTERNAL_ERROR');
    expect(body.message).toBe('An unexpected internal error occurred');
    expect(JSON.stringify(body)).not.toContain('cluster-primary');
    expect(JSON.stringify(body)).not.toContain('staging/key');
    expect(body.requestId).toBeTruthy();
  });

  it('returns 405 Method Not Allowed with Allow header, 400 on malformed JSON, and 413 on oversized body', async () => {
    const app = createApp({ allowedOrigins: ['https://shop.printdesk.example'] });

    const wrongMethod = await invokeApp(app, 'POST', '/health');
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers['allow']).toBe('GET, HEAD');
    expect(wrongMethod.json()).toMatchObject({ code: 'METHOD_NOT_ALLOWED' });

    const unknownRoute = await invokeApp(app, 'POST', '/does-not-exist');
    expect(unknownRoute.status).toBe(404);
    expect(unknownRoute.json()).toMatchObject({ code: 'NOT_FOUND' });

    const malformedJson = await invokeApp(app, 'POST', '/health', {
      body: '{"bad":',
    });
    expect(malformedJson.status).toBe(400);
    expect(malformedJson.json()).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Invalid JSON request body',
    });

    const oversized = await invokeApp(app, 'POST', '/health', {
      body: JSON.stringify({ pad: 'a'.repeat(70_000) }),
    });
    expect(oversized.status).toBe(413);
    expect(oversized.json()).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });

  it('enforces backend response schema validation through sendValidatedJson', async () => {
    const app = express();
    app.get('/ok', (_req, res) => {
      sendValidatedJson(res, 200, LogoutResponseSchema, { ok: true, extra: 'stripped' });
    });
    app.get('/bad', (_req, res, next) => {
      try {
        sendValidatedJson(res, 200, LogoutResponseSchema, { ok: false });
      } catch (err) {
        next(err);
      }
    });
    app.use(createErrorHandler());

    const okRes = await invokeApp(app, 'GET', '/ok');
    expect(okRes.status).toBe(200);
    expect(okRes.json()).toEqual({ ok: true });

    const badRes = await invokeApp(app, 'GET', '/bad');
    expect(badRes.status).toBe(500);
    expect(badRes.json()).toMatchObject({ code: 'INTERNAL_ERROR' });
  });
});
