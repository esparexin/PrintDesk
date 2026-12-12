import { Router } from 'express';
import { SHOP_ROUTES } from '@printdesk/contracts';
import { createShopController } from '../controllers/shop.controller.js';
import {
  createRequireAuthMiddleware,
  createRequireCsrfMiddleware,
  createRequireShopMembershipMiddleware,
} from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { ShopService } from '../services/shop.service.js';

/**
 * Mounts centralized shop registration, membership management, and public shop routes.
 */
export function createShopRouter(authService: AuthService, shopService: ShopService): Router {
  const router = Router();
  const controller = createShopController(shopService);
  const requireAuth = createRequireAuthMiddleware(authService);
  const requireCsrf = createRequireCsrfMiddleware(authService);
  const requireMember = createRequireShopMembershipMiddleware();
  const requireOwner = createRequireShopMembershipMiddleware('OWNER');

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

  return router;
}
