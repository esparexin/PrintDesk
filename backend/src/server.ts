import type { Server } from 'node:http';
import {
  createLogger,
  createMsg91EmailClient,
  createShutdownHandler,
  defaultMongoLifecycle,
  loadRootEnv,
  parseAuthEnv,
  parseBackendEnv,
  parseMsg91Env,
  type Logger,
  type MongoLifecycle,
} from '@printdesk/server-core';
import { createApp } from './app.js';
import { createMongoAuthRepositories, createMongoShopRepositories } from './repositories/index.js';
import {
  createAuthService,
  createShopService,
  type AuthService,
  type ShopService,
} from './services/index.js';

export interface RunningBackendServer {
  server: Server;
  logger: Logger;
  shutdown: (signal: string) => Promise<void>;
}

export interface BackendServerDeps {
  mongoLifecycle?: MongoLifecycle;
  authService?: AuthService;
  shopService?: ShopService;
}

function createProductionServices(rawEnv?: NodeJS.ProcessEnv): {
  authService: AuthService;
  shopService: ShopService;
} {
  const authEnv = parseAuthEnv(rawEnv);
  const msg91Env = parseMsg91Env(rawEnv);
  const msg91Client = createMsg91EmailClient(msg91Env);
  const authRepos = createMongoAuthRepositories();
  const shopRepos = createMongoShopRepositories();

  const authService = createAuthService({
    repos: authRepos,
    shopRepos,
    sendOtpEmail: async ({ email, code, expiryMinutes }) => {
      await msg91Client.sendTemplateEmail({
        toEmail: email,
        variables: {
          otp: code,
          expiryMinutes: String(expiryMinutes),
        },
      });
    },
    config: authEnv,
  });

  const shopService = createShopService({ shopRepos, authRepos });
  return { authService, shopService };
}

/**
 * Executes the predictable backend startup sequence and registers graceful shutdown hooks.
 */
export async function startBackendServer(
  rawEnv?: NodeJS.ProcessEnv,
  registerSignals = true,
  deps: BackendServerDeps | MongoLifecycle = defaultMongoLifecycle,
): Promise<RunningBackendServer> {
  if (rawEnv === undefined) {
    loadRootEnv();
  }
  const env = parseBackendEnv(rawEnv);
  const logger = createLogger('backend', env.logLevel);
  const resolvedDeps: BackendServerDeps = 'connect' in deps ? { mongoLifecycle: deps } : deps;
  const mongoLifecycle = resolvedDeps.mongoLifecycle ?? defaultMongoLifecycle;
  const services =
    resolvedDeps.authService && resolvedDeps.shopService
      ? { authService: resolvedDeps.authService, shopService: resolvedDeps.shopService }
      : createProductionServices(rawEnv);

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
    authService: services.authService,
    shopService: services.shopService,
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
