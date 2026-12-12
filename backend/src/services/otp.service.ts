import {
  OTP_POLICY,
  RequestOtpSchema,
  VerifyOtpSchema,
  type RequestOtpResponse,
} from '@printdesk/contracts';
import {
  createRateLimitedError,
  createUnauthorizedError,
  generateNumericOtp,
  hashWithSecret,
  parseWithSchema,
  verifyHmacHash,
} from '@printdesk/server-core';
import type { AuthRepositories } from '../repositories/interfaces.js';

export interface OtpPolicyConfig {
  sessionSecret: string;
  otpExpiryMinutes: number;
  otpMaxAttempts: number;
  otpResendCooldownSeconds: number;
}

export interface SendOtpEmailFn {
  (input: { email: string; code: string; expiryMinutes: number }): Promise<void>;
}

/**
 * Issues a single-use 6-digit email OTP respecting cooldown policies and records audit trails.
 */
export async function issueEmailOtp(
  repos: AuthRepositories,
  sendOtpEmail: SendOtpEmailFn,
  config: OtpPolicyConfig,
  now: Date,
  rawInput: unknown,
): Promise<RequestOtpResponse> {
  const { email } = parseWithSchema(RequestOtpSchema, rawInput);
  const latest = await repos.findLatestOtpByEmail(email);

  if (latest && latest.consumedAt === null) {
    const elapsedSeconds = (now.getTime() - latest.createdAt.getTime()) / 1000;
    if (elapsedSeconds < config.otpResendCooldownSeconds) {
      throw createRateLimitedError(
        'OTP resend cooldown active',
        'Please wait before requesting another verification code',
      );
    }
  }

  const code = generateNumericOtp(OTP_POLICY.length);
  const codeHash = hashWithSecret(`${email}:${code}`, config.sessionSecret);
  const expiresAt = new Date(now.getTime() + config.otpExpiryMinutes * 60_000);
  const otp = await repos.createOtp({
    email,
    codeHash,
    maxAttempts: config.otpMaxAttempts,
    expiresAt,
  });

  await sendOtpEmail({ email, code, expiryMinutes: config.otpExpiryMinutes });
  await repos.recordAudit({
    action: 'AUTH_OTP_REQUESTED',
    targetType: 'OTP',
    targetId: otp.id,
  });

  return {
    accepted: true,
    expiresInSeconds: config.otpExpiryMinutes * 60,
    resendCooldownSeconds: config.otpResendCooldownSeconds,
  };
}

/**
 * Verifies an email OTP against expiry, max attempts, and atomic single-use guards.
 */
export async function verifyAndConsumeOtp(
  repos: AuthRepositories,
  config: OtpPolicyConfig,
  now: Date,
  rawInput: unknown,
): Promise<string> {
  const { email, code } = parseWithSchema(VerifyOtpSchema, rawInput);
  const latest = await repos.findLatestOtpByEmail(email);

  if (!latest || latest.consumedAt !== null || latest.expiresAt.getTime() <= now.getTime()) {
    throw createUnauthorizedError('Invalid or expired verification code');
  }

  if (latest.attempts >= latest.maxAttempts) {
    throw createRateLimitedError(
      'OTP maximum verification attempts reached',
      'Maximum verification attempts reached; please request a new code',
    );
  }

  const isMatch = verifyHmacHash(`${email}:${code}`, latest.codeHash, config.sessionSecret);
  if (!isMatch) {
    await repos.incrementOtpAttempts(latest.id);
    throw createUnauthorizedError('Invalid or expired verification code');
  }

  const consumed = await repos.consumeOtpAtomically(latest.id, now);
  if (!consumed) {
    throw createUnauthorizedError('Verification code has already been used or expired');
  }

  return email;
}
