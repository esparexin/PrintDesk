import express, { Router } from 'express';
import { BILLING_ROUTES } from '@printdesk/contracts';
import { createBillingController } from '../controllers/billing.controller.js';
import { createRequireAuthMiddleware, createRequireCsrfMiddleware } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import type { AuthService } from '../services/auth.service.js';
import type { BillingService } from '../services/billing.service.js';

/** Mounts owner billing, Razorpay checkout/webhook, and invoice retrieval routes. */
export function createBillingRouter(
  authService: AuthService,
  billingService: BillingService,
): Router {
  const router = Router();
  const controller = createBillingController(billingService);
  const requireAuth = createRequireAuthMiddleware(authService, {
    includePlatformAccess: false,
  });
  const requireCsrf = createRequireCsrfMiddleware(authService);
  const billingMutationLimiter = createRateLimiter({
    keyPrefix: 'billing-write',
    windowMs: 60_000,
    maxRequests: 20,
  });

  router.get(BILLING_ROUTES.overview, requireAuth, controller.getOverview);
  router.post(
    BILLING_ROUTES.createRazorpayOrder,
    requireAuth,
    requireCsrf,
    billingMutationLimiter,
    controller.createRazorpayOrder,
  );
  router.post(
    BILLING_ROUTES.verifyRazorpayPayment,
    requireAuth,
    requireCsrf,
    billingMutationLimiter,
    controller.verifyRazorpayPayment,
  );
  router.post(
    BILLING_ROUTES.submitOfflinePayment,
    requireAuth,
    requireCsrf,
    billingMutationLimiter,
    controller.submitOfflinePayment,
  );
  router.get(BILLING_ROUTES.invoiceDetail, requireAuth, controller.getInvoiceDetail);
  router.post(
    BILLING_ROUTES.razorpayWebhook,
    express.raw({ type: 'application/json', limit: '64kb' }),
    controller.handleRazorpayWebhook,
  );

  return router;
}
