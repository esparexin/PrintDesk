import type { AdminRole, AuthSessionResponse } from '@printdesk/contracts';
import { generateOpaqueToken, hashOpaqueToken, hashWithSecret } from '@printdesk/server-core';
import type {
  AuthRepositories,
  SessionRecord,
  ShopRepositories,
} from '../repositories/interfaces.js';
import type { OtpPolicyConfig } from './otp.service.js';

export interface AuthServiceConfig extends OtpPolicyConfig {
  sessionTtlDays: number;
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'strict' | 'none';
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

/** Issues a new server-managed session + CSRF token pair and builds the AuthSessionResponse. */
export async function issueAuthenticatedSession(input: {
  repos: AuthRepositories;
  shopRepos: Pick<ShopRepositories, 'listMembershipsForUser'>;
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
  const effectiveAdminRole = resolveEffectiveAdminRole(
    input.user.email,
    input.user.adminRole,
    input.isSuperAdminEmail,
  );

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
    response: {
      authenticated: true,
      user: { id: input.user.id, email: input.user.email, name: input.user.name },
      activeShopId,
      memberships,
      csrfToken,
      isSuperAdmin: effectiveAdminRole === 'SUPER_ADMIN',
      ...(effectiveAdminRole ? { adminRole: effectiveAdminRole } : {}),
    },
  };
}
