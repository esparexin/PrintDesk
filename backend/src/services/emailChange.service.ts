import {
  ConfirmEmailChangeSchema,
  OTP_POLICY,
  RequestEmailChangeSchema,
  type AuthSessionResponse,
  type RequestEmailChangeResponse,
} from '@printdesk/contracts';
import {
  createConflictError,
  createRateLimitedError,
  createUnauthorizedError,
  generateNumericOtp,
  hashWithSecret,
  parseWithSchema,
  verifyHmacHash,
} from '@printdesk/server-core';
import type {
  AuthRepositories,
  SessionRecord,
  ShopRepositories,
} from '../repositories/interfaces.js';
import {
  issueAuthenticatedSession,
  type AuthServiceConfig,
  type SendOtpEmailFn,
} from './auth.service.js';

export interface EmailChangeDeps {
  repos: AuthRepositories;
  shopRepos: Pick<ShopRepositories, 'listMembershipsForUser'>;
  sendOtpEmail: SendOtpEmailFn;
  config: AuthServiceConfig;
  isSuperAdminEmail?: (email: string) => boolean;
  now: () => Date;
  audit: (
    actorUserId: string,
    action: string,
    targetType: 'USER' | 'EMAIL_CHANGE' | 'SESSION',
    targetId: string,
    shopId?: string | null,
  ) => Promise<void>;
}

function emailChangeOtpPayload(
  kind: 'current' | 'new',
  userId: string,
  currentEmail: string,
  newEmail: string,
  code: string,
): string {
  return `${kind}-email-change:${userId}:${currentEmail}:${newEmail}:${code}`;
}

/**
 * Coordinates dual-OTP verification for changing an authenticated user's login email.
 */
export function createEmailChangeActions(deps: EmailChangeDeps) {
  return {
    async requestEmailChange(
      userId: string,
      rawInput: unknown,
    ): Promise<RequestEmailChangeResponse> {
      const { newEmail } = parseWithSchema(RequestEmailChangeSchema, rawInput);
      const user = await deps.repos.findUserById(userId);
      if (!user || !user.isActive) {
        throw createUnauthorizedError('Authentication required');
      }
      if (newEmail === user.email) {
        throw createConflictError('New email must differ from current email');
      }
      const existingOwner = await deps.repos.findUserByEmail(newEmail);
      if (existingOwner) {
        throw createConflictError('An account with this email already exists');
      }

      const currentTime = deps.now();
      const latest = await deps.repos.findLatestEmailChangeByUser(user.id);
      if (latest && latest.consumedAt === null) {
        const elapsed = (currentTime.getTime() - latest.createdAt.getTime()) / 1000;
        if (elapsed < deps.config.otpResendCooldownSeconds) {
          throw createRateLimitedError(
            'Email change OTP cooldown active',
            'Please wait before requesting another verification code',
          );
        }
      }

      const currentCode = generateNumericOtp(OTP_POLICY.length);
      const newCode = generateNumericOtp(OTP_POLICY.length);
      const secret = deps.config.sessionSecret;
      const challenge = await deps.repos.createEmailChangeChallenge({
        userId: user.id,
        currentEmail: user.email,
        newEmail,
        currentCodeHash: hashWithSecret(
          emailChangeOtpPayload('current', user.id, user.email, newEmail, currentCode),
          secret,
        ),
        newCodeHash: hashWithSecret(
          emailChangeOtpPayload('new', user.id, user.email, newEmail, newCode),
          secret,
        ),
        maxAttempts: deps.config.otpMaxAttempts,
        expiresAt: new Date(currentTime.getTime() + deps.config.otpExpiryMinutes * 60_000),
      });

      await deps.sendOtpEmail({
        email: user.email,
        code: currentCode,
        expiryMinutes: deps.config.otpExpiryMinutes,
      });
      await deps.sendOtpEmail({
        email: newEmail,
        code: newCode,
        expiryMinutes: deps.config.otpExpiryMinutes,
      });
      await deps.audit(user.id, 'AUTH_EMAIL_CHANGE_REQUESTED', 'EMAIL_CHANGE', challenge.id);

      return {
        accepted: true,
        newEmail,
        expiresInSeconds: deps.config.otpExpiryMinutes * 60,
        resendCooldownSeconds: deps.config.otpResendCooldownSeconds,
      };
    },

    async confirmEmailChange(
      session: SessionRecord,
      rawInput: unknown,
    ): Promise<{ sessionToken: string; response: AuthSessionResponse }> {
      const parsed = parseWithSchema(ConfirmEmailChangeSchema, rawInput);
      const currentTime = deps.now();
      const user = await deps.repos.findUserById(session.userId);
      if (!user || !user.isActive) {
        throw createUnauthorizedError('Authentication required');
      }

      const latest = await deps.repos.findLatestEmailChangeByUser(user.id);
      if (
        !latest ||
        latest.consumedAt !== null ||
        latest.expiresAt.getTime() <= currentTime.getTime() ||
        latest.currentEmail !== user.email ||
        latest.newEmail !== parsed.newEmail
      ) {
        throw createUnauthorizedError('Invalid or expired verification codes');
      }
      if (latest.attempts >= latest.maxAttempts) {
        throw createRateLimitedError(
          'Email change maximum verification attempts reached',
          'Maximum verification attempts reached; please request new codes',
        );
      }

      const secret = deps.config.sessionSecret;
      const currentValid = verifyHmacHash(
        emailChangeOtpPayload(
          'current',
          user.id,
          user.email,
          parsed.newEmail,
          parsed.currentEmailCode,
        ),
        latest.currentCodeHash,
        secret,
      );
      const newValid = verifyHmacHash(
        emailChangeOtpPayload('new', user.id, user.email, parsed.newEmail, parsed.newEmailCode),
        latest.newCodeHash,
        secret,
      );
      if (!currentValid || !newValid) {
        await deps.repos.incrementEmailChangeAttempts(latest.id);
        throw createUnauthorizedError('Invalid or expired verification codes');
      }

      const existingOwner = await deps.repos.findUserByEmail(parsed.newEmail);
      if (existingOwner && existingOwner.id !== user.id) {
        throw createConflictError('An account with this email already exists');
      }

      const consumed = await deps.repos.consumeEmailChangeAtomically(latest.id, currentTime);
      if (!consumed) {
        throw createUnauthorizedError('Verification codes have already been used or expired');
      }

      const originalEmail = user.email;
      // Revoke existing sessions before changing email so failures never leave old sessions active on newEmail.
      await deps.repos.revokeAllSessionsForUser(user.id, currentTime);

      const updatedUser = await deps.repos.updateUserEmail(user.id, parsed.newEmail);
      if (!updatedUser) {
        throw createUnauthorizedError('Authentication required');
      }

      let issued: Awaited<ReturnType<typeof issueAuthenticatedSession>>;
      try {
        issued = await issueAuthenticatedSession({
          repos: deps.repos,
          shopRepos: deps.shopRepos,
          config: deps.config,
          now: currentTime,
          user: updatedUser,
          preferredShopId: session.activeShopId,
          ...(deps.isSuperAdminEmail ? { isSuperAdminEmail: deps.isSuperAdminEmail } : {}),
        });
      } catch (err) {
        // Best-effort compensating rollback of non-transactional email update; sessions remain revoked fail-closed.
        try {
          await deps.repos.updateUserEmail(user.id, originalEmail);
        } catch {
          await deps
            .audit(user.id, 'AUTH_EMAIL_CHANGE_ROLLBACK_FAILED', 'USER', user.id)
            .catch(() => undefined);
        }
        throw err;
      }

      await deps.audit(
        user.id,
        'AUTH_EMAIL_CHANGED',
        'USER',
        user.id,
        issued.response.activeShopId,
      );
      return { sessionToken: issued.sessionToken, response: issued.response };
    },
  };
}
