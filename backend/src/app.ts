import express, { type Express } from 'express';
import type { Logger } from '@printdesk/server-core';
import { createCorsMiddleware } from './middleware/cors.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createSecurityMiddleware } from './middleware/security.js';
import { createHealthRouter } from './routes/health.js';

export interface CreateAppOptions {
  allowedOrigins?: readonly string[];
  trustProxy?: boolean;
  logger?: Logger;
}

/**
 * Creates the Express application without opening network sockets or database connections.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  if (options.trustProxy) {
    app.set('trust proxy', 1);
  }

  app.use(createSecurityMiddleware());
  app.use(createCorsMiddleware(options.allowedOrigins ?? []));
  app.use(createHealthRouter());
  app.use(notFoundHandler);
  app.use(createErrorHandler(options.logger));

  return app;
}
