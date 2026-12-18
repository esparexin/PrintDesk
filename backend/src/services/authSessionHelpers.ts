import {
  ADMIN_ROLES,
  buildSystemPlatformAccess,
  type AdminRole,
  type AuthSessionResponse,
  type MembershipSummaryDto,
  type PlatformAccessDto,
} from '@printdesk/contracts';
import { generateOpaqueToken, hashOpaqueToken, hashWithSecret } from '@printdesk/server-core';
import type {
  AuthRepositories,
  PlatformRbacRepository,
  SessionRecord,
  ShopRepositories,
} from '../repositories/index.js';
import type { OtpPolicyConfig, SendOtpEmailFn } from './otp.service.js';

export interface AuthServiceConfig extends OtpPolicyConfig {
  sessionTtlDays: number;
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'strict' | 'none';
}

export interface CommonSessionServiceDeps {
  repos: AuthRepositories;
  shopRepos: Pick<ShopRepositories, 'listMembershipsForUser'>;
  platformRbacRepos?: Pick<PlatformRbacRepository, 'resolveUserPlatformAccess'>;
  sendOtpEmail: SendOtpEmailFn;
  config: AuthServiceConfig;
  isSuperAdminEmail?: (email: string) => boolean;
}

export function deriveCsrfToken(sessionTokenHash: string, secret: string): string {
  return hashWithSecret(sessionTokenHash, secret);
}

export function resolveEffectiveAdminRole(
  email: string,
  dbAdminRole: AdminRole | undefined,
  isSuperAdminEmail?: (email: string) => boolean,
): AdminRole | undefined {
  if (isSuperAdminEmail?.(email)) return 'SUPER_ADMIN';
  return dbAdminRole;
}

export function toLegacyAdminRole(access: PlatformAccessDto | undefined): AdminRole | undefined {
  if (!access) return undefined;
  return (ADMIN_ROLES as readonly string[]).includes(access.roleKey)
    ? (access.roleKey as AdminRole)
    : undefined;
}

export async function resolvePlatformAccessForUser(input: {
  user: { id: string; email: string; adminRole?: AdminRole | undefined };
  platformRbacRepos?: Pick<PlatformRbacRepository, 'resolveUserPlatformAccess'>;
  isSuperAdminEmail?: (email: string) => boolean;
}): Promise<PlatformAccessDto | undefined> {
  if (input.platformRbacRepos) {
    return input.platformRbacRepos.resolveUserPlatformAccess({
      userId: input.user.id,
      email: input.user.email,
      legacyAdminRole: input.user.adminRole,
      ...(input.isSuperAdminEmail ? { isSuperAdminEmail: input.isSuperAdminEmail } : {}),
    });
  }
  const isEnv = Boolean(input.isSuperAdminEmail?.(input.user.email));
  const legacyRole = resolveEffectiveAdminRole(
    input.user.email,
    input.user.adminRole,
    input.isSuperAdminEmail,
  );
  return legacyRole ? buildSystemPlatformAccess(legacyRole, { isEnvSuperAdmin: isEnv }) : undefined;
}

export function buildAuthSessionPayload(input: {
  user: { id: string; email: string; name: string | null };
  activeShopId: string | null;
  memberships: MembershipSummaryDto[];
  csrfToken: string;
  platformAccess?: PlatformAccessDto | undefined;
}): AuthSessionResponse {
  const legacyRole = toLegacyAdminRole(input.platformAccess);
  return {
    authenticated: true,
    user: input.user,
    activeShopId: input.activeShopId,
    memberships: input.memberships,
    csrfToken: input.csrfToken,
    isSuperAdmin: input.platformAccess?.roleKey === 'SUPER_ADMIN',
    ...(legacyRole ? { adminRole: legacyRole } : {}),
    ...(input.platformAccess ? { platformAccess: input.platformAccess } : {}),
  };
}

/** Issues a new server-managed session + CSRF token pair and builds the AuthSessionResponse. */
export async function issueAuthenticatedSession(input: {
  repos: AuthRepositories;
  shopRepos: Pick<ShopRepositories, 'listMembershipsForUser'>;
  platformRbacRepos?: Pick<PlatformRbacRepository, 'resolveUserPlatformAccess'>;
  config: AuthServiceConfig;
  now: Date;
  user: { id: string; email: string; name: string | null; adminRole?: AdminRole | undefined };
  preferredShopId?: string | null;
  isSuperAdminEmail?: (email: string) => boolean;
}): Promise<{ session: SessionRecord; sessionToken: string; response: AuthSessionResponse }> {
  const memberships = await input.shopRepos.listMembershipsForUser(input.user.id);
  const hasPreferred = input.preferredShopId
    ? memberships.some((m) => m.shopId === input.preferredShopId)
    : false;
  const activeShopId = hasPreferred
    ? (input.preferredShopId ?? null)
    : (memberships[0]?.shopId ?? null);
  const sessionToken = generateOpaqueToken(32);
  const tokenHash = hashOpaqueToken(sessionToken);
  const csrfToken = deriveCsrfToken(tokenHash, input.config.sessionSecret);
  const expiresAt = new Date(input.now.getTime() + input.config.sessionTtlDays * 86_400_000);
  const platformAccess = await resolvePlatformAccessForUser({
    user: input.user,
    ...(input.platformRbacRepos ? { platformRbacRepos: input.platformRbacRepos } : {}),
    ...(input.isSuperAdminEmail ? { isSuperAdminEmail: input.isSuperAdminEmail } : {}),
  });

  const session = await input.repos.createSession({
    userId: input.user.id,
    tokenHash,
    csrfTokenHash: hashOpaqueToken(csrfToken),
    activeShopId,
    expiresAt,
  });

  return {
    session,
    sessionToken,
    response: buildAuthSessionPayload({
      user: { id: input.user.id, email: input.user.email, name: input.user.name },
      activeShopId,
      memberships,
      csrfToken,
      platformAccess,
    }),
  };
}

export function issueSessionForServiceDeps(
  deps: Pick<
    CommonSessionServiceDeps,
    'repos' | 'shopRepos' | 'platformRbacRepos' | 'config' | 'isSuperAdminEmail'
  >,
  user: { id: string; email: string; name: string | null; adminRole?: AdminRole | undefined },
  now: Date,
  preferredShopId?: string | null,
) {
  return issueAuthenticatedSession({
    repos: deps.repos,
    shopRepos: deps.shopRepos,
    ...(deps.platformRbacRepos ? { platformRbacRepos: deps.platformRbacRepos } : {}),
    config: deps.config,
    now,
    user,
    ...(preferredShopId !== undefined ? { preferredShopId } : {}),
    ...(deps.isSuperAdminEmail ? { isSuperAdminEmail: deps.isSuperAdminEmail } : {}),
  });
}
