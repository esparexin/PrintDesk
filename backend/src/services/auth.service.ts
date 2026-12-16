import {
  SelectShopSchema,
  type AdminRole,
  type AuthSessionResponse,
  type AuthUserDto,
  type MembershipSummaryDto,
  type RequestOtpResponse,
} from '@printdesk/contracts';
import {
  createForbiddenError,
  createUnauthorizedError,
  hashOpaqueToken,
  parseWithSchema,
} from '@printdesk/server-core';
import type {
  AuthRepositories,
  SessionRecord,
  ShopRepositories,
} from '../repositories/interfaces.js';
import {
  deriveCsrfToken,
  issueAuthenticatedSession,
  resolveEffectiveAdminRole,
  type AuthServiceConfig,
} from './authSessionHelpers.js';
import { issueEmailOtp, verifyAndConsumeOtp, type SendOtpEmailFn } from './otp.service.js';

export { issueAuthenticatedSession, type AuthServiceConfig, type SendOtpEmailFn };

export interface AuthServiceDeps {
  repos: AuthRepositories;
  shopRepos: Pick<ShopRepositories, 'listMembershipsForUser' | 'findMembership'>;
  sendOtpEmail: SendOtpEmailFn;
  config: AuthServiceConfig;
  isSuperAdminEmail?: (email: string) => boolean;
  now?: () => Date;
}

export interface SessionContext {
  authenticated: boolean;
  session: SessionRecord | null;
  user: AuthUserDto | null;
  activeShopId: string | null;
  memberships: MembershipSummaryDto[];
  csrfToken: string | null;
  isSuperAdmin?: boolean | undefined;
  adminRole?: AdminRole | undefined;
}

export interface AuthService {
  readonly config: AuthServiceConfig;
  requestOtp(rawInput: unknown): Promise<RequestOtpResponse>;
  verifyOtp(rawInput: unknown): Promise<{ sessionToken: string; response: AuthSessionResponse }>;
  resolveSession(sessionToken: string | null): Promise<SessionContext>;
  verifyCsrfToken(session: SessionRecord, headerToken: string | undefined): boolean;
  selectActiveShop(session: SessionRecord, rawInput: unknown): Promise<AuthSessionResponse>;
  logout(sessionToken: string | null, actorUserId: string | null): Promise<void>;
}

const UNAUTHENTICATED_CONTEXT: SessionContext = {
  authenticated: false,
  session: null,
  user: null,
  activeShopId: null,
  memberships: [],
  csrfToken: null,
  isSuperAdmin: false,
};

/**
 * Creates the centralized session, CSRF, and shop-selection lifecycle service.
 */
export function createAuthService(deps: AuthServiceDeps): AuthService {
  const now = deps.now ?? (() => new Date());
  const isSuperAdminEmail = deps.isSuperAdminEmail ?? (() => false);

  async function buildSessionResponse(
    session: SessionRecord,
    user: AuthUserDto,
    dbAdminRole: AdminRole | undefined,
    preloadedMemberships?: Awaited<ReturnType<typeof deps.shopRepos.listMembershipsForUser>>,
  ): Promise<AuthSessionResponse> {
    const memberships =
      preloadedMemberships ?? (await deps.shopRepos.listMembershipsForUser(user.id));
    const hasActive = memberships.some((m) => m.shopId === session.activeShopId);
    const activeShopId = hasActive ? session.activeShopId : (memberships[0]?.shopId ?? null);
    const effectiveAdminRole = resolveEffectiveAdminRole(
      user.email,
      dbAdminRole,
      isSuperAdminEmail,
    );
    return {
      authenticated: true,
      user,
      activeShopId,
      memberships,
      csrfToken: deriveCsrfToken(session.tokenHash, deps.config.sessionSecret),
      isSuperAdmin: effectiveAdminRole === 'SUPER_ADMIN',
      ...(effectiveAdminRole ? { adminRole: effectiveAdminRole } : {}),
    };
  }

  return {
    config: deps.config,

    requestOtp(rawInput) {
      return issueEmailOtp(deps.repos, deps.sendOtpEmail, deps.config, now(), rawInput);
    },

    async verifyOtp(rawInput) {
      const currentTime = now();
      const email = await verifyAndConsumeOtp(deps.repos, deps.config, currentTime, rawInput);
      const user = await deps.repos.findOrCreateUserByEmail(email);
      if (!user.isActive) {
        throw createForbiddenError('User account is disabled');
      }

      const { session, sessionToken, response } = await issueAuthenticatedSession({
        repos: deps.repos,
        shopRepos: deps.shopRepos,
        config: deps.config,
        now: currentTime,
        user,
        isSuperAdminEmail,
      });

      await deps.repos.recordAudit({
        shopId: response.activeShopId,
        actorUserId: user.id,
        action: 'AUTH_OTP_VERIFIED',
        targetType: 'SESSION',
        targetId: session.id,
      });

      return { sessionToken, response };
    },

    async resolveSession(sessionToken) {
      if (!sessionToken) return UNAUTHENTICATED_CONTEXT;
      const session = await deps.repos.findActiveSessionByTokenHash(
        hashOpaqueToken(sessionToken),
        now(),
      );
      if (!session) return UNAUTHENTICATED_CONTEXT;
      const [user, memberships] = await Promise.all([
        deps.repos.findUserById(session.userId),
        deps.shopRepos.listMembershipsForUser(session.userId),
      ]);
      if (!user || !user.isActive) return UNAUTHENTICATED_CONTEXT;
      const authUser: AuthUserDto = { id: user.id, email: user.email, name: user.name };
      const summary = await buildSessionResponse(session, authUser, user.adminRole, memberships);
      return { ...summary, session };
    },

    verifyCsrfToken(session, headerToken) {
      if (!headerToken) return false;
      const expected = deriveCsrfToken(session.tokenHash, deps.config.sessionSecret);
      return hashOpaqueToken(headerToken) === session.csrfTokenHash && headerToken === expected;
    },

    async selectActiveShop(session, rawInput) {
      const { shopId } = parseWithSchema(SelectShopSchema, rawInput);
      const membership = await deps.shopRepos.findMembership(shopId, session.userId);
      if (!membership || !membership.isActive) {
        throw createForbiddenError('Shop membership required');
      }

      await deps.repos.updateSessionActiveShop(session.id, shopId);
      const user = await deps.repos.findUserById(session.userId);
      if (!user) {
        throw createUnauthorizedError('Authentication required');
      }

      await deps.repos.recordAudit({
        shopId,
        actorUserId: user.id,
        action: 'SESSION_SHOP_SELECTED',
        targetType: 'SHOP',
        targetId: shopId,
      });

      return buildSessionResponse(
        { ...session, activeShopId: shopId },
        { id: user.id, email: user.email, name: user.name },
        user.adminRole,
      );
    },

    async logout(sessionToken, actorUserId) {
      if (!sessionToken) return;
      await deps.repos.revokeSessionByTokenHash(hashOpaqueToken(sessionToken), now());
      if (actorUserId) {
        await deps.repos.recordAudit({ actorUserId, action: 'AUTH_LOGOUT', targetType: 'SESSION' });
      }
    },
  };
}
