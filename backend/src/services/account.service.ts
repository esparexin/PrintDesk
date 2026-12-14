import {
  UpdateProfileSchema,
  type AuthSessionResponse,
  type AuthUserDto,
  type RequestEmailChangeResponse,
  type RevokeSessionsResponse,
  type SessionListResponse,
} from '@printdesk/contracts';
import {
  createConflictError,
  createNotFoundError,
  createUnauthorizedError,
  parseWithSchema,
} from '@printdesk/server-core';
import type {
  AuthRepositories,
  SessionRecord,
  ShopRepositories,
} from '../repositories/interfaces.js';
import type { AuthServiceConfig, SendOtpEmailFn } from './auth.service.js';
import { createEmailChangeActions } from './emailChange.service.js';

export interface AccountServiceDeps {
  repos: AuthRepositories;
  shopRepos: Pick<ShopRepositories, 'listMembershipsForUser'>;
  sendOtpEmail: SendOtpEmailFn;
  config: AuthServiceConfig;
  isSuperAdminEmail?: (email: string) => boolean;
  now?: () => Date;
}

export interface AccountService {
  updateProfile(userId: string, rawInput: unknown): Promise<AuthUserDto>;
  requestEmailChange(userId: string, rawInput: unknown): Promise<RequestEmailChangeResponse>;
  confirmEmailChange(
    session: SessionRecord,
    rawInput: unknown,
  ): Promise<{ sessionToken: string; response: AuthSessionResponse }>;
  listSessions(userId: string, currentSessionId: string): Promise<SessionListResponse>;
  revokeSession(
    userId: string,
    currentSessionId: string,
    targetSessionId: string,
  ): Promise<RevokeSessionsResponse>;
  revokeOtherSessions(userId: string, currentSessionId: string): Promise<RevokeSessionsResponse>;
}

/**
 * Manages authenticated profile updates, dual-OTP email changes, and multi-device session controls.
 */
export function createAccountService(deps: AccountServiceDeps): AccountService {
  const now = deps.now ?? (() => new Date());
  const audit = (
    actorUserId: string,
    action: string,
    targetType: 'USER' | 'EMAIL_CHANGE' | 'SESSION',
    targetId: string,
    shopId?: string | null,
  ) =>
    deps.repos.recordAudit({
      actorUserId,
      action,
      targetType,
      targetId,
      ...(shopId !== undefined ? { shopId } : {}),
    });

  const emailChange = createEmailChangeActions({
    repos: deps.repos,
    shopRepos: deps.shopRepos,
    sendOtpEmail: deps.sendOtpEmail,
    config: deps.config,
    ...(deps.isSuperAdminEmail ? { isSuperAdminEmail: deps.isSuperAdminEmail } : {}),
    now,
    audit,
  });

  return {
    async updateProfile(userId, rawInput) {
      const { name } = parseWithSchema(UpdateProfileSchema, rawInput);
      const updated = await deps.repos.updateUserName(userId, name);
      if (!updated || !updated.isActive) {
        throw createUnauthorizedError('Authentication required');
      }
      await audit(updated.id, 'AUTH_PROFILE_UPDATED', 'USER', updated.id);
      return { id: updated.id, email: updated.email, name: updated.name };
    },

    requestEmailChange: emailChange.requestEmailChange,
    confirmEmailChange: emailChange.confirmEmailChange,

    async listSessions(userId, currentSessionId) {
      const active = await deps.repos.listActiveSessionsForUser(userId, now());
      return {
        items: active.map((item) => ({
          id: item.id,
          activeShopId: item.activeShopId,
          createdAt: item.createdAt.toISOString(),
          expiresAt: item.expiresAt.toISOString(),
          isCurrent: item.id === currentSessionId,
        })),
      };
    },

    async revokeSession(userId, currentSessionId, targetSessionId) {
      if (targetSessionId === currentSessionId) {
        throw createConflictError('Use sign out to end your current session');
      }
      const revoked = await deps.repos.revokeSessionByIdForUser(userId, targetSessionId, now());
      if (!revoked) {
        throw createNotFoundError('Active session not found');
      }
      await audit(userId, 'AUTH_SESSION_REVOKED', 'SESSION', targetSessionId);
      return { ok: true, revokedCount: 1 };
    },

    async revokeOtherSessions(userId, currentSessionId) {
      const revokedCount = await deps.repos.revokeOtherSessionsForUser(
        userId,
        currentSessionId,
        now(),
      );
      await audit(userId, 'AUTH_SESSIONS_REVOKED_OTHERS', 'SESSION', currentSessionId);
      return { ok: true, revokedCount };
    },
  };
}
