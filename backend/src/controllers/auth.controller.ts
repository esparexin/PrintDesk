import type { Request, Response } from 'express';
import {
  attachSessionCookie,
  clearSessionCookie,
  getAuthenticatedState,
  readSessionCookie,
} from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import { asyncHandler } from './http.js';

/**
 * Creates Express controllers for OTP delivery, verification, session queries, and logout.
 */
export function createAuthController(authService: AuthService) {
  return {
    requestOtp: asyncHandler(async (req: Request, res: Response) => {
      const result = await authService.requestOtp(req.body);
      res.status(200).json(result);
    }),

    verifyOtp: asyncHandler(async (req: Request, res: Response) => {
      const { sessionToken, response } = await authService.verifyOtp(req.body);
      attachSessionCookie(res, sessionToken, authService.config);
      res.status(200).json(response);
    }),

    getMe: asyncHandler(async (req: Request, res: Response) => {
      const token = readSessionCookie(req);
      const context = await authService.resolveSession(token);
      res.status(200).json({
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
      res.status(200).json(updated);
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
