import {
  SelectShopSchema,
  type AdminRole,
  type AuthSessionResponse,
  type AuthUserDto,
  type MembershipSummaryDto,
  type PlatformAccessDto,
  type RequestOtpResponse,
} from '@printdesk/contracts';
import {
  createForbiddenError,
  createUnauthorizedError,
  hashOpaqueToken,
  parseWithSchema,
} from '@printdesk/server-core';
import type { SessionRecord, ShopRepositories } from '../repositories/index.js';
import {
  buildAuthSessionPayload,
  deriveCsrfToken,
  issueAuthenticatedSession,
  issueSessionForServiceDeps,
  resolvePlatformAccessForUser,
  type AuthServiceConfig,
  type CommonSessionServiceDeps,
} from './authSessionHelpers.js';
import { issueEmailOtp, verifyAndConsumeOtp } from './otp.service.js';

export { issueAuthenticatedSession, type AuthServiceConfig };

export type AuthServiceDeps = Omit<CommonSessionServiceDeps, 'shopRepos'> & {
  shopRepos: Pick<ShopRepositories, 'listMembershipsForUser' | 'findMembership'>;
  now?: () => Date;
};

export interface SessionContext {
  authenticated: boolean;
  session: SessionRecord | null;
  user: AuthUserDto | null;
  activeShopId: string | null;
  memberships: MembershipSummaryDto[];
  csrfToken: string | null;
  isSuperAdmin?: boolean | undefined;
  adminRole?: AdminRole | undefined;
  platformAccess?: PlatformAccessDto | undefined;
}

export interface ResolveSessionOptions {
  includePlatformAccess?: boolean;
}

export interface AuthService {
  readonly config: AuthServiceConfig;
  requestOtp(rawInput: unknown): Promise<RequestOtpResponse>;
  verifyOtp(rawInput: unknown): Promise<{ sessionToken: string; response: AuthSessionResponse }>;
  resolveSession(
    sessionToken: string | null,
    options?: ResolveSessionOptions,
  ): Promise<SessionContext>;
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
    includePlatformAccess = true,
  ): Promise<AuthSessionResponse> {
    const memberships =
      preloadedMemberships ?? (await deps.shopRepos.listMembershipsForUser(user.id));
    const hasActive = memberships.some((m) => m.shopId === session.activeShopId);
    const activeShopId = hasActive ? session.activeShopId : (memberships[0]?.shopId ?? null);
    const platformAccess = includePlatformAccess
      ? await resolvePlatformAccessForUser({
          user: { id: user.id, email: user.email, adminRole: dbAdminRole },
          ...(deps.platformRbacRepos ? { platformRbacRepos: deps.platformRbacRepos } : {}),
          isSuperAdminEmail,
        })
      : undefined;
    return buildAuthSessionPayload({
      user,
      activeShopId,
      memberships,
      csrfToken: deriveCsrfToken(session.tokenHash, deps.config.sessionSecret),
      platformAccess,
    });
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

      const { session, sessionToken, response } = await issueSessionForServiceDeps(
        { ...deps, isSuperAdminEmail },
        user,
        currentTime,
      );

      await deps.repos.recordAudit({
        shopId: response.activeShopId,
        actorUserId: user.id,
        action: 'AUTH_OTP_VERIFIED',
        targetType: 'SESSION',
        targetId: session.id,
      });

      return { sessionToken, response };
    },

    async resolveSession(sessionToken, options) {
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
      const summary = await buildSessionResponse(
        session,
        authUser,
        user.adminRole,
        memberships,
        options?.includePlatformAccess ?? true,
      );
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
