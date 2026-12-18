import express, { type Express } from 'express';
import { createServiceUnavailableError, type Logger } from '@printdesk/server-core';
import { createCorsMiddleware } from './middleware/cors.js';
import { createErrorHandler, createRouteFallbackHandler } from './middleware/errorHandler.js';
import { createSecurityMiddleware } from './middleware/security.js';
import { createAdminRouter } from './routes/admin.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createBillingRouter } from './routes/billing.routes.js';
import { createHealthRouter } from './routes/health.js';
import { createLegalAgreementRouter } from './routes/legalAgreement.routes.js';
import { createOrderRouter, type OrderRateLimitOptions } from './routes/order.routes.js';
import { createShopRouter } from './routes/shop.routes.js';
import { createSiteLegalRouter } from './routes/siteLegal.routes.js';
import type { AccountService } from './services/account.service.js';
import type { AdminService } from './services/admin.service.js';
import type { AuthService } from './services/auth.service.js';
import type { BillingService } from './services/billing.service.js';
import type { LegalAgreementService } from './services/legalAgreement.service.js';
import type { OperatorOrderService } from './services/operatorOrder.service.js';
import type { OrderEventsBroker } from './services/orderEventsBroker.js';
import type { OrderService } from './services/order.service.js';
import type { PlatformOwnersService } from './services/platformOwners.service.js';
import type { PlatformRbacService } from './services/platformRbac.service.js';
import type { SavedLayoutService } from './services/savedLayout.service.js';
import type { ShopService } from './services/shop.service.js';
import type { SiteLegalService } from './services/siteLegal.service.js';
import type { StaffInvitationService } from './services/staffInvitation.service.js';

export interface CreateAppOptions {
  allowedOrigins?: readonly string[];
  trustProxy?: boolean;
  logger?: Logger;
  authService?: AuthService;
  accountService?: AccountService | undefined;
  adminService?: AdminService | undefined;
  platformRbacService?: PlatformRbacService | undefined;
  platformOwnersService?: PlatformOwnersService | undefined;
  billingService?: BillingService | undefined;
  siteLegalService?: SiteLegalService | undefined;
  legalAgreementService?: LegalAgreementService | undefined;
  shopService?: ShopService;
  invitationService?: StaffInvitationService | undefined;
  orderService?: OrderService;
  operatorOrderService?: OperatorOrderService | undefined;
  savedLayoutService?: SavedLayoutService | undefined;
  orderEventsBroker?: OrderEventsBroker | undefined;
  orderRateLimits?: OrderRateLimitOptions;
  isDependencyReady?: (() => boolean) | undefined;
}

/**
 * Configures the centralized Express application with security, CORS, routes, and error handling.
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

  if (options.isDependencyReady) {
    const checkReady = options.isDependencyReady;
    app.use((_req, _res, next) => {
      if (!checkReady()) {
        next(
          createServiceUnavailableError(
            'Database dependency not ready',
            'Database service temporarily unavailable',
          ),
        );
        return;
      }
      next();
    });
  }

  if (options.authService) {
    app.use(createAuthRouter(options.authService, options.accountService));
  }
  if (options.authService && options.adminService) {
    app.use(
      createAdminRouter(
        options.authService,
        options.adminService,
        options.billingService,
        options.platformRbacService,
        options.platformOwnersService,
      ),
    );
  }
  if (options.authService && options.billingService) {
    app.use(createBillingRouter(options.authService, options.billingService));
  }
  if (options.siteLegalService) {
    app.use(createSiteLegalRouter(options.siteLegalService, options.authService));
  }
  if (options.authService && options.legalAgreementService) {
    app.use(createLegalAgreementRouter(options.authService, options.legalAgreementService));
  }
  if (options.authService && options.shopService) {
    app.use(createShopRouter(options.authService, options.shopService, options.invitationService));
  }
  if (options.orderService) {
    app.use(
      createOrderRouter(options.orderService, {
        ...options.orderRateLimits,
        authService: options.authService,
        legalAgreementService: options.legalAgreementService,
        operatorOrderService: options.operatorOrderService,
        savedLayoutService: options.savedLayoutService,
        eventsBroker: options.orderEventsBroker,
      }),
    );
  }

  app.use(createRouteFallbackHandler(app));
  app.use(createErrorHandler(options.logger));

  return app;
}
