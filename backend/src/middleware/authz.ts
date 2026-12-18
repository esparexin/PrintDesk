import type { RequestHandler, Response } from 'express';
import {
  canAdminPerform,
  canRolePerform,
  hasLegacyAdminCapability,
  hasPlatformPermission,
  type AdminCapability,
  type AdminRole,
  type OperatorCapability,
  type PlatformPermission,
  type UserRole,
} from '@printdesk/contracts';
import { createForbiddenError } from '@printdesk/server-core';
import type { SessionContext } from '../services/auth.service.js';
import { getAuthenticatedState } from './auth.js';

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

/** Enforces a granular platform permission from resolved DB-backed platform access. */
export function createRequirePlatformPermissionMiddleware(
  permission: PlatformPermission,
): RequestHandler {
  return (_req, res, next) => {
    try {
      const { context } = getAuthenticatedState(res);
      if (!hasPlatformPermission(context.platformAccess, permission)) {
        next(createForbiddenError('Admin permission required'));
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** Enforces an authorized platform admin role + capability from shared contracts. */
export function createRequireAdminCapabilityMiddleware(
  capability: AdminCapability,
): RequestHandler {
  return (_req, res, next) => {
    try {
      const { context } = getAuthenticatedState(res);
      if (context.platformAccess) {
        if (!hasLegacyAdminCapability(context.platformAccess, capability)) {
          next(createForbiddenError('Admin permission required'));
          return;
        }
        next();
        return;
      }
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
