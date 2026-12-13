import { Router } from 'express';
import { SHOP_ROUTES } from '@printdesk/contracts';
import { createShopController } from '../controllers/shop.controller.js';
import {
  createRequireAuthMiddleware,
  createRequireCsrfMiddleware,
  createRequireShopMembershipMiddleware,
} from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import type { AuthService } from '../services/auth.service.js';
import type { ShopService } from '../services/shop.service.js';
import type { StaffInvitationService } from '../services/staffInvitation.service.js';

/**
 * Mounts centralized shop lifecycle, staff invitations, memberships, activity, and public routes.
 */
export function createShopRouter(
  authService: AuthService,
  shopService: ShopService,
  invitationService?: StaffInvitationService,
): Router {
  const router = Router();
  const controller = createShopController(shopService, invitationService);
  const requireAuth = createRequireAuthMiddleware(authService);
  const requireCsrf = createRequireCsrfMiddleware(authService);
  const requireMember = createRequireShopMembershipMiddleware();
  const requireOwner = createRequireShopMembershipMiddleware('OWNER');

  const invitationLimiter = createRateLimiter({
    keyPrefix: 'staff-invitation',
    windowMs: 60_000,
    maxRequests: 20,
  });

  router.get(SHOP_ROUTES.publicBySlug, controller.getPublicShop);

  router.post(SHOP_ROUTES.create, requireAuth, requireCsrf, controller.createShop);
  router.get(SHOP_ROUTES.listMine, requireAuth, controller.listMyShops);
  router.get(SHOP_ROUTES.detail, requireAuth, requireMember, controller.getShopDetail);
  router.patch(SHOP_ROUTES.update, requireAuth, requireCsrf, requireOwner, controller.updateShop);
  router.post(SHOP_ROUTES.members, requireAuth, requireCsrf, requireOwner, controller.addMember);
  router.delete(
    SHOP_ROUTES.member,
    requireAuth,
    requireCsrf,
    requireOwner,
    controller.removeMember,
  );
  router.get(SHOP_ROUTES.activity, requireAuth, requireOwner, controller.listActivity);

  if (invitationService) {
    router.post(
      SHOP_ROUTES.invitations,
      requireAuth,
      requireCsrf,
      requireOwner,
      invitationLimiter,
      controller.createInvitation,
    );
    router.get(SHOP_ROUTES.invitations, requireAuth, requireOwner, controller.listShopInvitations);
    router.delete(
      SHOP_ROUTES.invitation,
      requireAuth,
      requireCsrf,
      requireOwner,
      controller.revokeInvitation,
    );
    router.get(SHOP_ROUTES.myInvitations, requireAuth, controller.listMyInvitations);
    router.post(
      SHOP_ROUTES.acceptInvitation,
      requireAuth,
      requireCsrf,
      invitationLimiter,
      controller.acceptInvitation,
    );
    router.post(
      SHOP_ROUTES.declineInvitation,
      requireAuth,
      requireCsrf,
      controller.declineInvitation,
    );
  }

  return router;
}
