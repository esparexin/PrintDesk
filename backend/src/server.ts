import type { Server } from 'node:http';
import {
  createLogger,
  createMongoOrderPersistence,
  createMongoSubscriptionPersistence,
  createMsg91EmailClient,
  createS3StorageAdapter,
  createShutdownHandler,
  defaultMongoLifecycle,
  loadRootEnv,
  parseAdminEnv,
  parseAuthEnv,
  parseBackendEnv,
  parseMsg91Env,
  parseS3Env,
  type BackendEnv,
  type Logger,
  type MongoLifecycle,
} from '@printdesk/server-core';
import { createApp } from './app.js';
import {
  createMongoAdminRepository,
  createMongoAuthRepositories,
  createMongoInvitationRepositories,
  createMongoShopActivityRepository,
  createMongoShopRepositories,
} from './repositories/index.js';
import {
  createAccountService,
  createAdminService,
  createAuthService,
  createOperatorOrderService,
  createOrderEventsBroker,
  createOrderService,
  createSavedLayoutService,
  createShopService,
  createStaffInvitationService,
  type AccountService,
  type AdminService,
  type AuthService,
  type OperatorOrderService,
  type OrderEventsBroker,
  type OrderService,
  type SavedLayoutService,
  type ShopService,
  type StaffInvitationService,
} from './services/index.js';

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
  shopService?: ShopService;
  invitationService?: StaffInvitationService;
  orderService?: OrderService;
  operatorOrderService?: OperatorOrderService;
  savedLayoutService?: SavedLayoutService;
  orderEventsBroker?: OrderEventsBroker;
}

function createProductionServices(env: BackendEnv, rawEnv?: NodeJS.ProcessEnv) {
  const adminEnv = parseAdminEnv(rawEnv);
  const authEnv = parseAuthEnv(rawEnv);
  const msg91Client = createMsg91EmailClient(parseMsg91Env(rawEnv));
  const authRepos = createMongoAuthRepositories();
  const shopRepos = createMongoShopRepositories();
  const invitationRepos = createMongoInvitationRepositories();
  const activityRepos = createMongoShopActivityRepository();
  const adminRepos = createMongoAdminRepository();
  const subscriptionPersistence = createMongoSubscriptionPersistence();
  const orderPersistence = createMongoOrderPersistence();
  const storage = env.customerUploadsEnabled ? createS3StorageAdapter(parseS3Env(rawEnv)) : null;
  const orderEventsBroker = createOrderEventsBroker({ orders: orderPersistence.orders });

  const sendOtpEmail = async ({
    email,
    code,
    expiryMinutes,
  }: {
    email: string;
    code: string;
    expiryMinutes: number;
  }) => {
    await msg91Client.sendTemplateEmail({
      toEmail: email,
      variables: { otp: code, expiryMinutes: String(expiryMinutes) },
    });
  };

  const authService = createAuthService({
    repos: authRepos,
    shopRepos,
    sendOtpEmail,
    config: authEnv,
    isSuperAdminEmail: adminEnv.isSuperAdminEmail,
  });

  const accountService = createAccountService({
    repos: authRepos,
    shopRepos,
    sendOtpEmail,
    config: authEnv,
    isSuperAdminEmail: adminEnv.isSuperAdminEmail,
  });

  const shopService = createShopService({
    shopRepos,
    activityRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos,
  });
  const invitationService = createStaffInvitationService({
    shopRepos,
    invitationRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos,
    sendInvitationEmail: async ({ email, shopName, role, inviteUrl, expiresInHours }) => {
      await msg91Client.sendTemplateEmail({
        toEmail: email,
        variables: {
          shopName,
          role,
          inviteUrl,
          expiresInHours: String(expiresInHours),
        },
      });
    },
    tokenSecret: authEnv.sessionSecret,
    appBaseUrl: env.frontendOrigins[0] ?? 'http://localhost:3000',
  });
  const orderService = createOrderService({
    shopRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos,
    orderPersistence,
    storage,
    uploadsEnabled: env.customerUploadsEnabled,
    externalMalwareScanEnabled: env.malwareScannerProvider === 'guardduty_s3',
    trackingTokenSecret: authEnv.sessionSecret,
    onOrderEvent: (event) => orderEventsBroker.publish(event),
  });
  const operatorOrderService = createOperatorOrderService({
    orders: orderPersistence.orders,
    storage,
    authRepos,
    shopRepos,
    onOrderEvent: (event) => orderEventsBroker.publish(event),
  });
  const savedLayoutService = createSavedLayoutService({
    orders: orderPersistence.orders,
    layouts: orderPersistence.layouts,
  });
  const adminService = createAdminService({
    adminRepos,
    planRepos: subscriptionPersistence.plans,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos,
  });
  return {
    authService,
    accountService,
    adminService,
    shopService,
    invitationService,
    orderService,
    operatorOrderService,
    savedLayoutService,
    orderEventsBroker,
  };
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
    ...services,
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
      services.orderEventsBroker?.closeAll();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
      await mongoLifecycle.disconnect(logger);
    },
  });

  return { server, logger, shutdown };
}
