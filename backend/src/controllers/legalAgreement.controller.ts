import type { Request, Response } from 'express';
import { LegalAgreementStatusResponseSchema } from '@printdesk/contracts';
import { getAuthenticatedState } from '../middleware/auth.js';
import type { LegalAgreementService } from '../services/legalAgreement.service.js';
import { applyPrivateNoStoreHeaders, asyncHandler, sendValidatedJson } from './http.js';

/** Express handlers for querying and accepting versioned PrintDesk legal agreements. */
export function createLegalAgreementController(legalAgreementService: LegalAgreementService) {
  return {
    getStatus: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const { user } = getAuthenticatedState(res);
      const payload = await legalAgreementService.getStatus(user.id, req.query);
      sendValidatedJson(res, 200, LegalAgreementStatusResponseSchema, payload);
    }),

    accept: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const { user } = getAuthenticatedState(res);
      const payload = await legalAgreementService.acceptAgreements(user.id, req.body);
      sendValidatedJson(res, 200, LegalAgreementStatusResponseSchema, payload);
    }),
  };
}
