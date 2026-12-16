import { Router } from 'express';
import { ADMIN_ROUTES, BILLING_ROUTES } from '@printdesk/contracts';
import { createAdminController } from '../controllers/admin.controller.js';
import { createAdminUsersController } from '../controllers/adminUsers.controller.js';
import {
  createRequireAdminCapabilityMiddleware,
  createRequireAuthMiddleware,
  createRequireCsrfMiddleware,
} from '../middleware/auth.js';
import type { AdminService } from '../services/admin.service.js';
import type { AuthService } from '../services/auth.service.js';
import type { BillingService } from '../services/billing.service.js';

/**
 * Mounts capability-gated platform admin dashboard, shops, RBAC users, plans, billing, and activity endpoints.
 */
export function createAdminRouter(
  authService: AuthService,
  adminService: AdminService,
  billingService?: BillingService,
): Router {
  const router = Router();
  const controller = createAdminController(adminService, billingService);
  const usersController = createAdminUsersController(adminService);
  const requireAuth = createRequireAuthMiddleware(authService);
  const requireCsrf = createRequireCsrfMiddleware(authService);
  const requireDashboard = createRequireAdminCapabilityMiddleware('canViewDashboard');
  const requireShops = createRequireAdminCapabilityMiddleware('canManageShops');
  const requireUsers = createRequireAdminCapabilityMiddleware('canManageUsers');
  const requireAdminRoles = createRequireAdminCapabilityMiddleware('canManageAdminRoles');
  const requirePlans = createRequireAdminCapabilityMiddleware('canManagePlans');
  const requireSubscriptions = createRequireAdminCapabilityMiddleware('canManageSubscriptions');
  const requireActivity = createRequireAdminCapabilityMiddleware('canViewActivity');
  const requireBilling = createRequireAdminCapabilityMiddleware('canManageBilling');

  router.get(ADMIN_ROUTES.dashboard, requireAuth, requireDashboard, controller.getDashboard);
  router.get(ADMIN_ROUTES.shops, requireAuth, requireShops, controller.listShops);
  router.patch(
    ADMIN_ROUTES.shopStatus,
    requireAuth,
    requireShops,
    requireCsrf,
    controller.updateShopStatus,
  );

  router.get(ADMIN_ROUTES.users, requireAuth, requireUsers, usersController.listUsers);
  router.patch(
    ADMIN_ROUTES.userStatus,
    requireAuth,
    requireUsers,
    requireCsrf,
    usersController.updateUserStatus,
  );
  router.patch(
    ADMIN_ROUTES.userRole,
    requireAuth,
    requireAdminRoles,
    requireCsrf,
    usersController.updateUserAdminRole,
  );

  router.get(ADMIN_ROUTES.plans, requireAuth, requirePlans, controller.listPlans);
  router.post(ADMIN_ROUTES.plans, requireAuth, requirePlans, requireCsrf, controller.createPlan);
  router.patch(
    ADMIN_ROUTES.planById,
    requireAuth,
    requirePlans,
    requireCsrf,
    controller.updatePlan,
  );
  router.post(
    ADMIN_ROUTES.publishPlan,
    requireAuth,
    requirePlans,
    requireCsrf,
    controller.publishPlan,
  );
  router.post(
    ADMIN_ROUTES.archivePlan,
    requireAuth,
    requirePlans,
    requireCsrf,
    controller.archivePlan,
  );

  router.get(
    ADMIN_ROUTES.subscriptions,
    requireAuth,
    requireSubscriptions,
    controller.listSubscriptions,
  );
  router.patch(
    ADMIN_ROUTES.ownerSubscription,
    requireAuth,
    requireSubscriptions,
    requireCsrf,
    controller.updateOwnerSubscription,
  );
  router.get(ADMIN_ROUTES.activity, requireAuth, requireActivity, controller.listActivity);

  if (billingService) {
    router.get(BILLING_ROUTES.adminPayments, requireAuth, requireBilling, controller.listPayments);
    router.post(
      BILLING_ROUTES.adminOfflineDecision,
      requireAuth,
      requireBilling,
      requireCsrf,
      controller.decideOfflinePayment,
    );
    router.get(BILLING_ROUTES.adminInvoices, requireAuth, requireBilling, controller.listInvoices);
    router.get(
      BILLING_ROUTES.adminConfig,
      requireAuth,
      requireBilling,
      controller.getPaymentConfig,
    );
  }

  return router;
}
