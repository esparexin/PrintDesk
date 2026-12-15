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
import type {
  AccountService,
  AdminService,
  AuthService,
  BillingService,
  LegalAgreementService,
  OperatorOrderService,
  OrderEventsBroker,
  OrderService,
  SavedLayoutService,
  ShopService,
  SiteLegalService,
  StaffInvitationService,
} from './services/index.js';
import { createProductionServices } from './services/productionServices.js';

export interface RunningBackendServer {
  server: Server;
  logger: Logger;
  shutdown: (signal: string) => Promise<void>;
}

export interface BackendServerDeps {
  mongoLifecycle?: MongoLifecycle;
  authService?: AuthService;
  accountService?: AccountService;
  adminService?: AdminService;
  billingService?: BillingService;
  siteLegalService?: SiteLegalService;
  legalAgreementService?: LegalAgreementService;
  shopService?: ShopService;
  invitationService?: StaffInvitationService;
  orderService?: OrderService;
  operatorOrderService?: OperatorOrderService;
  savedLayoutService?: SavedLayoutService;
  orderEventsBroker?: OrderEventsBroker;
}

/**
 * Executes the predictable backend startup sequence and registers graceful shutdown hooks.
 */
export async function startBackendServer(
  rawEnv?: NodeJS.ProcessEnv,
  registerSignals = true,
  deps: BackendServerDeps | MongoLifecycle = defaultMongoLifecycle,
): Promise<RunningBackendServer> {
  if (rawEnv === undefined) loadRootEnv();
  const env = parseBackendEnv(rawEnv);
  const logger = createLogger('backend', env.logLevel);
  const resolvedDeps: BackendServerDeps = 'connect' in deps ? { mongoLifecycle: deps } : deps;
  const mongoLifecycle = resolvedDeps.mongoLifecycle ?? defaultMongoLifecycle;
  const services =
    resolvedDeps.authService && resolvedDeps.shopService && resolvedDeps.orderService
      ? {
          authService: resolvedDeps.authService,
          accountService: resolvedDeps.accountService,
          adminService: resolvedDeps.adminService,
          billingService: resolvedDeps.billingService,
          siteLegalService: resolvedDeps.siteLegalService,
          legalAgreementService: resolvedDeps.legalAgreementService,
          shopService: resolvedDeps.shopService,
          invitationService: resolvedDeps.invitationService,
          orderService: resolvedDeps.orderService,
          operatorOrderService: resolvedDeps.operatorOrderService,
          savedLayoutService: resolvedDeps.savedLayoutService,
          orderEventsBroker: resolvedDeps.orderEventsBroker,
        }
      : createProductionServices(env, rawEnv);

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
    isDependencyReady: mongoLifecycle.isReady,
    ...services,
  });

  const server = await new Promise<Server>((resolve, reject) => {
    const httpServer = app.listen(env.port, () => {
      logger.info('Backend HTTP server listening', { port: env.port, nodeEnv: env.nodeEnv });
      resolve(httpServer);
    });
    httpServer.keepAliveTimeout = 65_000;
    httpServer.headersTimeout = 66_000;
    httpServer.once('error', reject);
  });

  const shutdown = createShutdownHandler({
    service: 'backend',
    logger,
    registerSignals,
    onShutdown: async () => {
      services.orderEventsBroker?.closeAll();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
      await mongoLifecycle.disconnect(logger);
    },
  });

  return { server, logger, shutdown };
}
