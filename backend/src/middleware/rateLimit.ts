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
  maxBuckets?: number;
}

const DEFAULT_MAX_BUCKETS = 10_000;

/**
 * Creates a bounded per-IP fixed-window rate limiter middleware with Retry-After support.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const buckets = new Map<string, RateBucket>();
  const maxBuckets = options.maxBuckets ?? DEFAULT_MAX_BUCKETS;

  return (req, res, next) => {
    const now = Date.now();
    if (buckets.size >= maxBuckets) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) {
          buckets.delete(key);
        }
      }
      if (buckets.size >= maxBuckets) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) {
          buckets.delete(oldestKey);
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
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      next(
        createRateLimitedError(
          `Rate limit exceeded for ${options.keyPrefix}`,
          'Too many requests; please try again shortly',
          undefined,
          retryAfterSec,
        ),
      );
      return;
    }

    existing.count += 1;
    next();
  };
}
