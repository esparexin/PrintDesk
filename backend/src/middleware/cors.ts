import cors from 'cors';
import type { RequestHandler } from 'express';
import { createForbiddenError } from '@printdesk/server-core';

/**
 * Enforces an explicit origin allowlist without wildcard credentialed origins.
 */
export function createCorsMiddleware(allowedOrigins: readonly string[]): RequestHandler {
  const allowlist = new Set(allowedOrigins);

  return cors({
    origin(origin, callback) {
      if (!origin || allowlist.has(origin)) {
        callback(null, true);
        return;
      }
      callback(createForbiddenError('CORS origin not allowed'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
}
