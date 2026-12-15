import type { RequestHandler } from 'express';
import type { UserRole } from '@printdesk/contracts';
import { createForbiddenError } from '@printdesk/server-core';
import type { LegalAgreementService } from '../services/legalAgreement.service.js';
import { getAuthenticatedState } from './auth.js';

/** Enforces that an authenticated shop owner/operator has accepted current required agreements for the shop. */
export function createRequireShopAgreementsMiddleware(
  legalAgreementService?: LegalAgreementService,
): RequestHandler {
  if (!legalAgreementService) {
    return (_req, _res, next) => next();
  }
  return async (req, res, next) => {
    try {
      const { user } = getAuthenticatedState(res);
      const shopId = typeof req.params.shopId === 'string' ? req.params.shopId : '';
      const role = res.locals.shopRole as UserRole | undefined;
      if (!shopId || !role) {
        next(createForbiddenError('Shop membership required'));
        return;
      }
      await legalAgreementService.assertAcceptedForShop(user.id, shopId, role);
      next();
    } catch (error) {
      next(error);
    }
  };
}
