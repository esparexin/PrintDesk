import { Router } from 'express';
import { ADMIN_ROUTES, BILLING_ROUTES } from '@printdesk/contracts';
import { createAdminController } from '../controllers/admin.controller.js';
import {
  createRequireAuthMiddleware,
  createRequireCsrfMiddleware,
  createRequireSuperAdminMiddleware,
} from '../middleware/auth.js';
import type { AdminService } from '../services/admin.service.js';
import type { AuthService } from '../services/auth.service.js';
import type { BillingService } from '../services/billing.service.js';

/**
 * Mounts Super Admin dashboard, shop management, plan management, subscription, billing, and activity endpoints.
 */
export function createAdminRouter(
  authService: AuthService,
  adminService: AdminService,
  billingService?: BillingService,
): Router {
  const router = Router();
  const controller = createAdminController(adminService, billingService);
  const requireAuth = createRequireAuthMiddleware(authService);
  const requireSuperAdmin = createRequireSuperAdminMiddleware();
  const requireCsrf = createRequireCsrfMiddleware(authService);

  router.get(ADMIN_ROUTES.dashboard, requireAuth, requireSuperAdmin, controller.getDashboard);
  router.get(ADMIN_ROUTES.shops, requireAuth, requireSuperAdmin, controller.listShops);
  router.patch(
    ADMIN_ROUTES.shopStatus,
    requireAuth,
    requireSuperAdmin,
    requireCsrf,
    controller.updateShopStatus,
  );

  router.get(ADMIN_ROUTES.plans, requireAuth, requireSuperAdmin, controller.listPlans);
  router.post(
    ADMIN_ROUTES.plans,
    requireAuth,
    requireSuperAdmin,
    requireCsrf,
    controller.createPlan,
  );
  router.patch(
    ADMIN_ROUTES.planById,
    requireAuth,
    requireSuperAdmin,
    requireCsrf,
    controller.updatePlan,
  );
  router.post(
    ADMIN_ROUTES.publishPlan,
    requireAuth,
    requireSuperAdmin,
    requireCsrf,
    controller.publishPlan,
  );
  router.post(
    ADMIN_ROUTES.archivePlan,
    requireAuth,
    requireSuperAdmin,
    requireCsrf,
    controller.archivePlan,
  );

  router.get(
    ADMIN_ROUTES.subscriptions,
    requireAuth,
    requireSuperAdmin,
    controller.listSubscriptions,
  );
  router.patch(
    ADMIN_ROUTES.ownerSubscription,
    requireAuth,
    requireSuperAdmin,
    requireCsrf,
    controller.updateOwnerSubscription,
  );
  router.get(ADMIN_ROUTES.activity, requireAuth, requireSuperAdmin, controller.listActivity);

  if (billingService) {
    router.get(
      BILLING_ROUTES.adminPayments,
      requireAuth,
      requireSuperAdmin,
      controller.listPayments,
    );
    router.post(
      BILLING_ROUTES.adminOfflineDecision,
      requireAuth,
      requireSuperAdmin,
      requireCsrf,
      controller.decideOfflinePayment,
    );
    router.get(
      BILLING_ROUTES.adminInvoices,
      requireAuth,
      requireSuperAdmin,
      controller.listInvoices,
    );
    router.get(
      BILLING_ROUTES.adminConfig,
      requireAuth,
      requireSuperAdmin,
      controller.getPaymentConfig,
    );
  }

  return router;
}
