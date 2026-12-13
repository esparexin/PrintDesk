import type { Request, Response } from 'express';
import { AuthSessionResponseSchema, RequestOtpResponseSchema } from '@printdesk/contracts';
import {
  attachSessionCookie,
  clearSessionCookie,
  getAuthenticatedState,
  readSessionCookie,
} from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import { asyncHandler, sendValidatedJson } from './http.js';

/**
 * Creates Express controllers for OTP delivery, verification, session queries, and logout.
 */
export function createAuthController(authService: AuthService) {
  return {
    requestOtp: asyncHandler(async (req: Request, res: Response) => {
      const result = await authService.requestOtp(req.body);
      sendValidatedJson(res, 200, RequestOtpResponseSchema, result);
    }),

    verifyOtp: asyncHandler(async (req: Request, res: Response) => {
      const { sessionToken, response } = await authService.verifyOtp(req.body);
      attachSessionCookie(res, sessionToken, authService.config);
      sendValidatedJson(res, 200, AuthSessionResponseSchema, response);
    }),

    getMe: asyncHandler(async (req: Request, res: Response) => {
      const token = readSessionCookie(req);
      const context = await authService.resolveSession(token);
      sendValidatedJson(res, 200, AuthSessionResponseSchema, {
        authenticated: context.authenticated,
        user: context.user,
        activeShopId: context.activeShopId,
        memberships: context.memberships,
        csrfToken: context.csrfToken,
      });
    }),

    selectShop: asyncHandler(async (req: Request, res: Response) => {
      const { session } = getAuthenticatedState(res);
      const updated = await authService.selectActiveShop(session, req.body);
      sendValidatedJson(res, 200, AuthSessionResponseSchema, updated);
    }),

    logout: asyncHandler(async (req: Request, res: Response) => {
      const token = readSessionCookie(req);
      const { user } = getAuthenticatedState(res);
      await authService.logout(token, user.id);
      clearSessionCookie(res, authService.config);
      res.status(200).json({ ok: true });
    }),
  };
}
