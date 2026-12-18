import { Router } from 'express';
import { ADMIN_ROUTES, BILLING_ROUTES } from '@printdesk/contracts';
import { createAdminController } from '../controllers/admin.controller.js';
import { createAdminUsersController } from '../controllers/adminUsers.controller.js';
import {
  createRequireAdminCapabilityMiddleware,
  createRequireAuthMiddleware,
  createRequireCsrfMiddleware,
  createRequirePlatformPermissionMiddleware,
} from '../middleware/auth.js';
import type { AdminService } from '../services/admin.service.js';
import type { AuthService } from '../services/auth.service.js';
import type { BillingService } from '../services/billing.service.js';
import type { PlatformOwnersService } from '../services/platformOwners.service.js';
import type { PlatformRbacService } from '../services/platformRbac.service.js';
import { mountPlatformRbacRoutes } from './platformRbac.routes.js';

/**
 * Mounts capability-gated platform admin dashboard, shops, RBAC users, plans, billing, and activity endpoints.
 */
export function createAdminRouter(
  authService: AuthService,
  adminService: AdminService,
  billingService?: BillingService,
  platformRbacService?: PlatformRbacService,
  platformOwnersService?: PlatformOwnersService,
): Router {
  const router = Router();
  const controller = createAdminController(adminService, billingService);
  const usersController = createAdminUsersController(adminService);
  const requireAuth = createRequireAuthMiddleware(authService);
  const requireCsrf = createRequireCsrfMiddleware(authService);
  const perm = createRequirePlatformPermissionMiddleware;
  const requireUsers = createRequireAdminCapabilityMiddleware('canManageUsers');
  const requireAdminRoles = createRequireAdminCapabilityMiddleware('canManageAdminRoles');

  router.get(
    ADMIN_ROUTES.dashboard,
    requireAuth,
    perm('platform.dashboard.view'),
    controller.getDashboard,
  );
  router.get(ADMIN_ROUTES.shops, requireAuth, perm('platform.shops.view'), controller.listShops);
  router.patch(
    ADMIN_ROUTES.shopStatus,
    requireAuth,
    perm('platform.shops.manage_status'),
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

  router.get(ADMIN_ROUTES.plans, requireAuth, perm('platform.plans.view'), controller.listPlans);
  router.post(
    ADMIN_ROUTES.plans,
    requireAuth,
    perm('platform.plans.manage'),
    requireCsrf,
    controller.createPlan,
  );
  router.patch(
    ADMIN_ROUTES.planById,
    requireAuth,
    perm('platform.plans.manage'),
    requireCsrf,
    controller.updatePlan,
  );
  router.post(
    ADMIN_ROUTES.publishPlan,
    requireAuth,
    perm('platform.plans.manage'),
    requireCsrf,
    controller.publishPlan,
  );
  router.post(
    ADMIN_ROUTES.archivePlan,
    requireAuth,
    perm('platform.plans.manage'),
    requireCsrf,
    controller.archivePlan,
  );

  router.get(
    ADMIN_ROUTES.subscriptions,
    requireAuth,
    perm('platform.subscriptions.view'),
    controller.listSubscriptions,
  );
  router.patch(
    ADMIN_ROUTES.ownerSubscription,
    requireAuth,
    perm('platform.subscriptions.manage'),
    requireCsrf,
    controller.updateOwnerSubscription,
  );
  router.get(
    ADMIN_ROUTES.activity,
    requireAuth,
    perm('platform.activity.view'),
    controller.listActivity,
  );

  if (billingService) {
    router.get(
      BILLING_ROUTES.adminPayments,
      requireAuth,
      perm('platform.billing.view'),
      controller.listPayments,
    );
    router.post(
      BILLING_ROUTES.adminOfflineDecision,
      requireAuth,
      perm('platform.billing.verify_offline'),
      requireCsrf,
      controller.decideOfflinePayment,
    );
    router.get(
      BILLING_ROUTES.adminInvoices,
      requireAuth,
      perm('platform.billing.view'),
      controller.listInvoices,
    );
    router.get(
      BILLING_ROUTES.adminConfig,
      requireAuth,
      perm('platform.billing.view'),
      controller.getPaymentConfig,
    );
  }

  if (platformRbacService && platformOwnersService) {
    mountPlatformRbacRoutes(router, authService, platformRbacService, platformOwnersService);
  }

  return router;
}
