import type { Request, Response } from 'express';
import {
  AuthSessionResponseSchema,
  AuthUserDtoSchema,
  DeleteAccountResponseSchema,
  LogoutResponseSchema,
  RequestEmailChangeResponseSchema,
  RequestOtpResponseSchema,
  RevokeSessionsResponseSchema,
  SessionListResponseSchema,
} from '@printdesk/contracts';
import {
  attachSessionCookie,
  clearSessionCookie,
  getAuthenticatedState,
  readSessionCookie,
} from '../middleware/auth.js';
import type { AccountService } from '../services/account.service.js';
import type { AuthService } from '../services/auth.service.js';
import {
  applyPrivateNoStoreHeaders,
  asyncHandler,
  readRouteParam,
  sendValidatedJson,
  type ResponseSchema,
} from './http.js';

function sendNoStoreJson<T>(
  res: Response,
  status: number,
  schema: ResponseSchema<T>,
  payload: unknown,
): void {
  applyPrivateNoStoreHeaders(res);
  sendValidatedJson(res, status, schema, payload);
}

/**
 * Creates Express controllers for OTP delivery, verification, session queries, account controls, and logout.
 */
export function createAuthController(authService: AuthService, accountService?: AccountService) {
  const requireAccount = (): AccountService => {
    if (!accountService) {
      throw new Error('Account service is not configured');
    }
    return accountService;
  };
  return {
    requestOtp: asyncHandler(async (req: Request, res: Response) => {
      const result = await authService.requestOtp(req.body);
      sendNoStoreJson(res, 200, RequestOtpResponseSchema, result);
    }),

    verifyOtp: asyncHandler(async (req: Request, res: Response) => {
      const { sessionToken, response } = await authService.verifyOtp(req.body);
      attachSessionCookie(res, sessionToken, authService.config);
      sendNoStoreJson(res, 200, AuthSessionResponseSchema, response);
    }),

    getMe: asyncHandler(async (req: Request, res: Response) => {
      const token = readSessionCookie(req);
      const context = await authService.resolveSession(token);
      sendNoStoreJson(res, 200, AuthSessionResponseSchema, {
        authenticated: context.authenticated,
        user: context.user,
        activeShopId: context.activeShopId,
        memberships: context.memberships,
        csrfToken: context.csrfToken,
        isSuperAdmin: context.isSuperAdmin ?? false,
        ...(context.adminRole ? { adminRole: context.adminRole } : {}),
        ...(context.platformAccess ? { platformAccess: context.platformAccess } : {}),
      });
    }),

    selectShop: asyncHandler(async (req: Request, res: Response) => {
      const { session } = getAuthenticatedState(res);
      const updated = await authService.selectActiveShop(session, req.body);
      sendNoStoreJson(res, 200, AuthSessionResponseSchema, updated);
    }),

    logout: asyncHandler(async (req: Request, res: Response) => {
      const token = readSessionCookie(req);
      const { user } = getAuthenticatedState(res);
      await authService.logout(token, user.id);
      clearSessionCookie(res, authService.config);
      sendNoStoreJson(res, 200, LogoutResponseSchema, { ok: true });
    }),

    updateProfile: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const result = await requireAccount().updateProfile(user.id, req.body);
      sendNoStoreJson(res, 200, AuthUserDtoSchema, result);
    }),

    requestEmailChange: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const result = await requireAccount().requestEmailChange(user.id, req.body);
      sendNoStoreJson(res, 200, RequestEmailChangeResponseSchema, result);
    }),

    confirmEmailChange: asyncHandler(async (req: Request, res: Response) => {
      const { session } = getAuthenticatedState(res);
      const { sessionToken, response } = await requireAccount().confirmEmailChange(
        session,
        req.body,
      );
      attachSessionCookie(res, sessionToken, authService.config);
      sendNoStoreJson(res, 200, AuthSessionResponseSchema, response);
    }),

    listSessions: asyncHandler(async (_req: Request, res: Response) => {
      const { session, user } = getAuthenticatedState(res);
      const result = await requireAccount().listSessions(user.id, session.id);
      sendNoStoreJson(res, 200, SessionListResponseSchema, result);
    }),

    revokeSession: asyncHandler(async (req: Request, res: Response) => {
      const { session, user } = getAuthenticatedState(res);
      const targetSessionId = readRouteParam(req, 'sessionId');
      const result = await requireAccount().revokeSession(user.id, session.id, targetSessionId);
      sendNoStoreJson(res, 200, RevokeSessionsResponseSchema, result);
    }),

    revokeOtherSessions: asyncHandler(async (_req: Request, res: Response) => {
      const { session, user } = getAuthenticatedState(res);
      const result = await requireAccount().revokeOtherSessions(user.id, session.id);
      sendNoStoreJson(res, 200, RevokeSessionsResponseSchema, result);
    }),

    deleteAccount: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const result = await requireAccount().deleteAccount(user.id, req.body);
      clearSessionCookie(res, authService.config);
      sendNoStoreJson(res, 200, DeleteAccountResponseSchema, result);
    }),
  };
}
