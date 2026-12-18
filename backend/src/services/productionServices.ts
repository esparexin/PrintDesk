import {
  createMongoBillingPersistence,
  createMongoOrderPersistence,
  createMongoSiteLegalPersistence,
  createMongoSubscriptionPersistence,
  createMsg91EmailClient,
  createRazorpayClient,
  createS3StorageAdapter,
  parseAdminEnv,
  parseAuthEnv,
  parseMsg91Env,
  parseRazorpayEnv,
  parseS3Env,
  type BackendEnv,
} from '@printdesk/server-core';
import {
  createMongoAdminRepository,
  createMongoAuthRepositories,
  createMongoInvitationRepositories,
  createMongoPlatformRbacRepository,
  createMongoShopActivityRepository,
  createMongoShopRepositories,
} from '../repositories/index.js';
import { createAccountService } from './account.service.js';
import { createAdminService } from './admin.service.js';
import { createAuthService } from './auth.service.js';
import { createBillingService } from './billing.service.js';
import { createLegalAgreementService } from './legalAgreement.service.js';
import { createOperatorOrderService } from './operatorOrder.service.js';
import { createOrderService } from './order.service.js';
import { createOrderEventsBroker } from './orderEventsBroker.js';
import { createPlatformOwnersService } from './platformOwners.service.js';
import { createPlatformRbacService } from './platformRbac.service.js';
import { createSavedLayoutService } from './savedLayout.service.js';
import { createShopService } from './shop.service.js';
import { createSiteLegalService } from './siteLegal.service.js';
import { createStaffInvitationService } from './staffInvitation.service.js';

/** Wires production MongoDB repositories, gateway clients, and domain services for the backend server. */
export function createProductionServices(env: BackendEnv, rawEnv?: NodeJS.ProcessEnv) {
  const adminEnv = parseAdminEnv(rawEnv);
  const authEnv = parseAuthEnv(rawEnv);
  const msg91Client = createMsg91EmailClient(parseMsg91Env(rawEnv));
  const authRepos = createMongoAuthRepositories();
  const shopRepos = createMongoShopRepositories();
  const invitationRepos = createMongoInvitationRepositories();
  const activityRepos = createMongoShopActivityRepository();
  const adminRepos = createMongoAdminRepository();
  const platformRbacRepos = createMongoPlatformRbacRepository();
  const billingPersistence = createMongoBillingPersistence();
  const siteLegalPersistence = createMongoSiteLegalPersistence();
  const razorpayClient = createRazorpayClient(parseRazorpayEnv(rawEnv));
  const subscriptionPersistence = createMongoSubscriptionPersistence();
  const orderPersistence = createMongoOrderPersistence();
  const storage = env.customerUploadsEnabled ? createS3StorageAdapter(parseS3Env(rawEnv)) : null;
  const orderEventsBroker = createOrderEventsBroker({
    orders: orderPersistence.orders,
    pollFileUpdates: env.malwareScannerProvider === 'guardduty_s3',
  });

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
    platformRbacRepos,
    sendOtpEmail,
    config: authEnv,
    isSuperAdminEmail: adminEnv.isSuperAdminEmail,
  });
  const accountService = createAccountService({
    repos: authRepos,
    shopRepos,
    platformRbacRepos,
    sendOtpEmail,
    config: authEnv,
    isSuperAdminEmail: adminEnv.isSuperAdminEmail,
  });
  const legalAgreementService = createLegalAgreementService({
    siteLegalRepos: siteLegalPersistence.settings,
    acceptanceRepos: siteLegalPersistence.acceptances,
    shopRepos,
    authRepos,
  });
  const shopService = createShopService({
    shopRepos,
    activityRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    legalAgreementService,
    platformRbacRepos,
    isSuperAdminEmail: adminEnv.isSuperAdminEmail,
    orderPersistence,
    storage,
    authRepos,
  });
  const invitationService = createStaffInvitationService({
    shopRepos,
    invitationRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    legalAgreementService,
    platformRbacRepos,
    isSuperAdminEmail: adminEnv.isSuperAdminEmail,
    authRepos,
    sendInvitationEmail: async ({ email, shopName, role, inviteUrl, expiresInHours }) => {
      await msg91Client.sendTemplateEmail({
        toEmail: email,
        variables: { shopName, role, inviteUrl, expiresInHours: String(expiresInHours) },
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
    platformRbacRepos,
    envSuperAdminEmails: adminEnv.superAdminEmails,
    isSuperAdminEmail: adminEnv.isSuperAdminEmail,
  });
  const platformRbacService = createPlatformRbacService({
    platformRbacRepos,
    authRepos,
    envSuperAdminEmails: adminEnv.superAdminEmails,
  });
  const platformOwnersService = createPlatformOwnersService({
    platformRbacRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos,
    isSuperAdminEmail: adminEnv.isSuperAdminEmail,
  });
  const billingService = createBillingService({
    paymentRepos: billingPersistence.payments,
    invoiceRepos: billingPersistence.invoices,
    planRepos: subscriptionPersistence.plans,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    shopRepos,
    authRepos,
    razorpay: razorpayClient,
  });
  const siteLegalService = createSiteLegalService({
    siteLegalRepos: siteLegalPersistence.settings,
    authRepos,
  });

  return {
    authService,
    accountService,
    adminService,
    platformRbacService,
    platformOwnersService,
    billingService,
    siteLegalService,
    legalAgreementService,
    shopService,
    invitationService,
    orderService,
    operatorOrderService,
    savedLayoutService,
    orderEventsBroker,
  };
}
