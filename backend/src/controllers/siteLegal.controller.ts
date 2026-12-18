import type { Request, Response } from 'express';
import { AdminSiteLegalDtoSchema, PublicSiteLegalDtoSchema } from '@printdesk/contracts';
import { getAuthenticatedState } from '../middleware/auth.js';
import type { SiteLegalService } from '../services/siteLegal.service.js';
import { applyPrivateNoStoreHeaders, asyncHandler, sendValidatedJson } from './http.js';

/** Express handlers for public contact/legal settings and Super Admin site-legal editor. */
export function createSiteLegalController(siteLegalService: SiteLegalService) {
  return {
    getPublic: asyncHandler(async (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      const payload = await siteLegalService.getPublicSettings();
      sendValidatedJson(res, 200, PublicSiteLegalDtoSchema, payload);
    }),

    getAdmin: asyncHandler(async (_req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const payload = await siteLegalService.getAdminSettings();
      sendValidatedJson(res, 200, AdminSiteLegalDtoSchema, payload);
    }),

    updateAdmin: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await siteLegalService.updateAdminSettings(
        user.id,
        req.body,
        context.platformAccess?.roleKey,
      );
      sendValidatedJson(res, 200, AdminSiteLegalDtoSchema, updated);
    }),
  };
}
