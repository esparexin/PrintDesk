import { Router } from 'express';
import { SITE_LEGAL_ROUTES } from '@printdesk/contracts';
import { createSiteLegalController } from '../controllers/siteLegal.controller.js';
import {
  createRequireAuthMiddleware,
  createRequireCsrfMiddleware,
  createRequirePlatformPermissionMiddleware,
} from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { SiteLegalService } from '../services/siteLegal.service.js';

/** Mounts public site contact/legal settings and Super Admin configuration endpoints. */
export function createSiteLegalRouter(
  siteLegalService: SiteLegalService,
  authService?: AuthService,
): Router {
  const router = Router();
  const controller = createSiteLegalController(siteLegalService);

  router.get(SITE_LEGAL_ROUTES.public, controller.getPublic);

  if (authService) {
    const requireAuth = createRequireAuthMiddleware(authService);
    const requireSiteLegal = createRequirePlatformPermissionMiddleware('platform.legal.manage');
    const requireCsrf = createRequireCsrfMiddleware(authService);

    router.get(SITE_LEGAL_ROUTES.admin, requireAuth, requireSiteLegal, controller.getAdmin);
    router.put(
      SITE_LEGAL_ROUTES.admin,
      requireAuth,
      requireSiteLegal,
      requireCsrf,
      controller.updateAdmin,
    );
  }

  return router;
}
