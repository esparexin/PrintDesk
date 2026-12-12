import type { RequestHandler } from 'express';
import { createRateLimitedError } from '@printdesk/server-core';

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}

/**
 * Creates a lightweight per-IP fixed-window rate limiter middleware.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const buckets = new Map<string, RateBucket>();

  return (req, _res, next) => {
    const now = Date.now();
    if (buckets.size > 10_000) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) {
          buckets.delete(key);
        }
      }
    }

    const clientIp = req.ip || 'unknown';
    const key = `${options.keyPrefix}:${clientIp}`;
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      next(
        createRateLimitedError(
          `Rate limit exceeded for ${options.keyPrefix}`,
          'Too many requests; please try again shortly',
        ),
      );
      return;
    }

    existing.count += 1;
    next();
  };
}
