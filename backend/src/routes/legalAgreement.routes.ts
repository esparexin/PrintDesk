import { Router } from 'express';
import { LEGAL_AGREEMENT_ROUTES } from '@printdesk/contracts';
import { createLegalAgreementController } from '../controllers/legalAgreement.controller.js';
import { createRequireAuthMiddleware, createRequireCsrfMiddleware } from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { LegalAgreementService } from '../services/legalAgreement.service.js';

/** Mounts authenticated agreement status and clickwrap acceptance routes. */
export function createLegalAgreementRouter(
  authService: AuthService,
  legalAgreementService: LegalAgreementService,
): Router {
  const router = Router();
  const controller = createLegalAgreementController(legalAgreementService);
  const requireAuth = createRequireAuthMiddleware(authService, {
    includePlatformAccess: false,
  });
  const requireCsrf = createRequireCsrfMiddleware(authService);

  router.get(LEGAL_AGREEMENT_ROUTES.status, requireAuth, controller.getStatus);
  router.post(LEGAL_AGREEMENT_ROUTES.accept, requireAuth, requireCsrf, controller.accept);

  return router;
}
