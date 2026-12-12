import type { Server } from 'node:http';
import {
  createLogger,
  createShutdownHandler,
  defaultMongoLifecycle,
  loadRootEnv,
  parseBackendEnv,
  type Logger,
  type MongoLifecycle,
} from '@printdesk/server-core';
import { createApp } from './app.js';

export interface RunningBackendServer {
  server: Server;
  logger: Logger;
  shutdown: (signal: string) => Promise<void>;
}

/**
 * Executes the predictable backend startup sequence and registers graceful shutdown hooks.
 */
export async function startBackendServer(
  rawEnv?: NodeJS.ProcessEnv,
  registerSignals = true,
  mongoLifecycle: MongoLifecycle = defaultMongoLifecycle,
): Promise<RunningBackendServer> {
  if (rawEnv === undefined) {
    loadRootEnv();
  }
  const env = parseBackendEnv(rawEnv);
  const logger = createLogger('backend', env.logLevel);

  await mongoLifecycle.connect({
    uri: env.mongoUri,
    dbName: env.mongoDbName,
    nodeEnv: env.nodeEnv,
    logger,
  });

  const app = createApp({
    allowedOrigins: env.frontendOrigins,
    trustProxy: env.trustProxy,
    logger,
  });

  const server = await new Promise<Server>((resolve, reject) => {
    const httpServer = app.listen(env.port, () => {
      logger.info('Backend HTTP server listening', { port: env.port, nodeEnv: env.nodeEnv });
      resolve(httpServer);
    });
    httpServer.once('error', reject);
  });

  const shutdown = createShutdownHandler({
    service: 'backend',
    logger,
    registerSignals,
    onShutdown: async () => {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
      await mongoLifecycle.disconnect(logger);
    },
  });

  return { server, logger, shutdown };
}
