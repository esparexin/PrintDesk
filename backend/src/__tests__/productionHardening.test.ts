import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
});
