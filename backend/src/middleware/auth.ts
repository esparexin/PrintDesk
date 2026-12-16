import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import {
  canAdminPerform,
  canRolePerform,
  SESSION_POLICY,
  type AdminCapability,
  type AdminRole,
  type AuthUserDto,
  type OperatorCapability,
  type UserRole,
} from '@printdesk/contracts';
import { createForbiddenError, createUnauthorizedError } from '@printdesk/server-core';
import type { SessionRecord } from '../repositories/interfaces.js';
import type { AuthService, AuthServiceConfig, SessionContext } from '../services/auth.service.js';

export interface ResolvedAuth {
  session: SessionRecord;
  user: AuthUserDto;
  context: SessionContext;
}

/**
 * Extracts the session cookie token from an incoming Express request.
 */
export function readSessionCookie(req: Request): string | null {
  const rawHeader = req.headers.cookie;
  if (!rawHeader) return null;
  const prefix = `${SESSION_POLICY.cookieName}=`;
  for (const segment of rawHeader.split(';')) {
    const trimmed = segment.trim();
    if (!trimmed.startsWith(prefix)) continue;
    const rawValue = trimmed.slice(prefix.length);
    if (!rawValue) return null;
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return null;
    }
  }
  return null;
}

function baseCookieOptions(config: AuthServiceConfig): CookieOptions {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: '/',
  };
}

/**
 * Serializes and attaches the HttpOnly session cookie with deployment-compatible attributes.
 */
export function attachSessionCookie(res: Response, token: string, config: AuthServiceConfig): void {
  res.cookie(SESSION_POLICY.cookieName, token, {
    ...baseCookieOptions(config),
    maxAge: config.sessionTtlDays * 86_400_000,
  });
}

/**
 * Clears the HttpOnly session cookie on logout.
 */
export function clearSessionCookie(res: Response, config: AuthServiceConfig): void {
  res.clearCookie(SESSION_POLICY.cookieName, baseCookieOptions(config));
}

/**
 * Returns the authenticated session attached to response locals, failing closed if absent.
 */
export function getAuthenticatedState(res: Response): ResolvedAuth {
  const state = res.locals.authState as ResolvedAuth | undefined;
  if (!state) throw createUnauthorizedError('Authentication required');
  return state;
}

/**
 * Enforces an active verified server-managed session.
 */
export function createRequireAuthMiddleware(authService: AuthService): RequestHandler {
  return async (req, res, next) => {
    try {
      const token = readSessionCookie(req);
      const context = await authService.resolveSession(token);
      if (!context.authenticated || !context.session || !context.user) {
        return next(createUnauthorizedError('Authentication required'));
      }
      res.locals.authState = { session: context.session, user: context.user, context };
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Validates the synchronizer CSRF header token bound to the current session.
 */
export function createRequireCsrfMiddleware(authService: AuthService): RequestHandler {
  return (req, res, next) => {
    try {
      const { session } = getAuthenticatedState(res);
      if (!authService.verifyCsrfToken(session, req.header(SESSION_POLICY.csrfHeaderName))) {
        return next(createForbiddenError('Invalid or missing CSRF token'));
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

function requireShopAccess(
  authorize: (role: UserRole) => boolean,
  deniedMessage: string,
): RequestHandler {
  return (req, res, next) => {
    try {
      const { context } = getAuthenticatedState(res);
      const shopId = typeof req.params.shopId === 'string' ? req.params.shopId : '';
      const membership = context.memberships.find((item) => item.shopId === shopId);
      if (!membership) {
        next(createForbiddenError('Shop membership required'));
        return;
      }
      if (!authorize(membership.role)) {
        next(createForbiddenError(deniedMessage));
        return;
      }
      res.locals.shopRole = membership.role;
      res.locals.shopActive = membership.shopActive;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function getAuthorizedShopRole(res: Response): UserRole | undefined {
  return res.locals.shopRole as UserRole | undefined;
}

export function getVerifiedShopActor(res: Response) {
  const { user } = getAuthenticatedState(res);
  const role = getAuthorizedShopRole(res) ?? null;
  const shopActive = Boolean(res.locals.shopActive);
  return {
    userId: user.id,
    ...(role ? { fallbackRole: role } : {}),
    verifiedActor: { isActiveUser: true, hasActiveMembership: Boolean(role && shopActive), role },
  };
}

/** Enforces active shop membership and optional role authorization on shop-scoped routes. */
export function createRequireShopMembershipMiddleware(requiredRole?: UserRole): RequestHandler {
  return requireShopAccess(
    (role) => !requiredRole || role === requiredRole,
    'Owner permission required',
  );
}

/** Enforces active shop membership plus a centralized operator capability from shared contracts. */
export function createRequireShopCapabilityMiddleware(
  capability: OperatorCapability,
): RequestHandler {
  return requireShopAccess((role) => canRolePerform(role, capability), 'Owner permission required');
}

export function resolveContextAdminRole(context: SessionContext): AdminRole | undefined {
  if (context.adminRole) return context.adminRole;
  return context.isSuperAdmin ? 'SUPER_ADMIN' : undefined;
}

/** Enforces an authorized platform admin role + capability from shared contracts. */
export function createRequireAdminCapabilityMiddleware(
  capability: AdminCapability,
): RequestHandler {
  return (_req, res, next) => {
    try {
      const { context } = getAuthenticatedState(res);
      const adminRole = resolveContextAdminRole(context);
      if (!canAdminPerform(adminRole, capability)) {
        next(createForbiddenError('Admin permission required'));
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
