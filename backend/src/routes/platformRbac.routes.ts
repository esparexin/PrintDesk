import type { Router } from 'express';
import { PLATFORM_RBAC_ROUTES } from '@printdesk/contracts';
import { createPlatformRbacController } from '../controllers/platformRbac.controller.js';
import {
  createRequireAnyPlatformPermissionMiddleware,
  createRequireAuthMiddleware,
  createRequireCsrfMiddleware,
  createRequirePlatformPermissionMiddleware,
} from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { PlatformOwnersService } from '../services/platformOwners.service.js';
import type { PlatformRbacService } from '../services/platformRbac.service.js';

/** Mounts Shop Owners management and Platform RBAC Roles & Team routes on the admin router. */
export function mountPlatformRbacRoutes(
  router: Router,
  authService: AuthService,
  rbacService: PlatformRbacService,
  ownersService: PlatformOwnersService,
) {
  const ctrl = createPlatformRbacController(rbacService, ownersService);
  const requireAuth = createRequireAuthMiddleware(authService);
  const requireCsrf = createRequireCsrfMiddleware(authService);
  const perm = createRequirePlatformPermissionMiddleware;
  const anyPerm = createRequireAnyPlatformPermissionMiddleware;

  router.get(
    PLATFORM_RBAC_ROUTES.owners,
    requireAuth,
    perm('platform.owners.view'),
    ctrl.listOwners,
  );
  router.patch(
    PLATFORM_RBAC_ROUTES.ownerStatus,
    requireAuth,
    perm('platform.owners.manage_status'),
    requireCsrf,
    ctrl.updateOwnerStatus,
  );

  router.get(
    PLATFORM_RBAC_ROUTES.platformRoles,
    requireAuth,
    anyPerm(['platform.roles.view', 'platform.staff.view', 'platform.staff.manage']),
    ctrl.listRoles,
  );
  router.post(
    PLATFORM_RBAC_ROUTES.platformRoles,
    requireAuth,
    perm('platform.roles.manage'),
    requireCsrf,
    ctrl.createRole,
  );
  router.patch(
    PLATFORM_RBAC_ROUTES.platformRoleById,
    requireAuth,
    perm('platform.roles.manage'),
    requireCsrf,
    ctrl.updateRole,
  );
  router.delete(
    PLATFORM_RBAC_ROUTES.platformRoleById,
    requireAuth,
    perm('platform.roles.manage'),
    requireCsrf,
    ctrl.deleteRole,
  );

  router.get(
    PLATFORM_RBAC_ROUTES.platformStaff,
    requireAuth,
    perm('platform.staff.view'),
    ctrl.listStaff,
  );
  router.post(
    PLATFORM_RBAC_ROUTES.platformStaff,
    requireAuth,
    perm('platform.staff.manage'),
    requireCsrf,
    ctrl.onboardStaff,
  );
  router.patch(
    PLATFORM_RBAC_ROUTES.platformStaffRole,
    requireAuth,
    perm('platform.staff.manage'),
    requireCsrf,
    ctrl.updateStaffRole,
  );
  router.patch(
    PLATFORM_RBAC_ROUTES.platformStaffStatus,
    requireAuth,
    perm('platform.staff.manage'),
    requireCsrf,
    ctrl.updateStaffStatus,
  );
  router.delete(
    PLATFORM_RBAC_ROUTES.platformStaffRemove,
    requireAuth,
    perm('platform.staff.manage'),
    requireCsrf,
    ctrl.removeStaff,
  );
}
