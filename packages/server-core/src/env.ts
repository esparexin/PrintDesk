import fs from 'node:fs';
import path from 'node:path';
import { OTP_POLICY } from '@printdesk/contracts';
import type { z } from 'zod';
import {
  AdminEnvSchema,
  AuthEnvSchema,
  BackendEnvSchema,
  configError,
  Msg91EnvSchema,
  RazorpayEnvSchema,
  S3EnvSchema,
  WorkerEnvSchema,
} from './envSchemas.js';
import type { LogLevel } from './logger.js';

function optionalTrimmed(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function normalizeOptionalFields(
  raw: Record<string, string | undefined>,
  keys: readonly string[],
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = { ...raw };
  for (const key of keys) out[key] = optionalTrimmed(raw[key]);
  return out;
}

/**
 * Loads the monorepo root .env file during local development without overriding existing env vars.
 */
export function loadRootEnv(startDir: string = process.cwd()): string | null {
  const nodeEnv = optionalTrimmed(process.env['NODE_ENV']);
  if (nodeEnv === 'production' || nodeEnv === 'test') return null;

  let currentDir = path.resolve(startDir);
  for (let depth = 0; depth < 6; depth += 1) {
    const candidateEnv = path.join(currentDir, '.env');
    const candidatePkg = path.join(currentDir, 'package.json');
    if (fs.existsSync(candidateEnv) && fs.existsSync(candidatePkg)) {
      const pkg = JSON.parse(fs.readFileSync(candidatePkg, 'utf8')) as { workspaces?: unknown };
      if (Array.isArray(pkg.workspaces)) {
        process.loadEnvFile(candidateEnv);
        return candidateEnv;
      }
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) break;
    currentDir = parentDir;
  }
  return null;
}

function parseSchema<T extends z.ZodType>(
  schema: T,
  input: Record<string, unknown>,
  scope: string,
): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.') || 'root'))];
  throw configError(`Invalid ${scope} environment configuration for: ${fields.join(', ')}`);
}

export function parseBackendEnv(raw: NodeJS.ProcessEnv = process.env) {
  const normalized = {
    ...normalizeOptionalFields(raw, [
      'NODE_ENV',
      'LOG_LEVEL',
      'TRUST_PROXY',
      'CUSTOMER_UPLOADS_ENABLED',
      'MALWARE_SCANNER_PROVIDER',
    ]),
    BACKEND_PORT: optionalTrimmed(raw['BACKEND_PORT']) ?? optionalTrimmed(raw['PORT']),
  };
  const p = parseSchema(BackendEnvSchema, normalized, 'backend');
  return {
    nodeEnv: p.NODE_ENV,
    logLevel: p.LOG_LEVEL as LogLevel,
    port: p.BACKEND_PORT,
    frontendOrigins: p.FRONTEND_ORIGIN,
    trustProxy: p.TRUST_PROXY,
    customerUploadsEnabled: p.CUSTOMER_UPLOADS_ENABLED,
    malwareScannerProvider: p.MALWARE_SCANNER_PROVIDER,
    mongoUri: p.MONGODB_URI,
    mongoDbName: p.MONGODB_DB_NAME,
  };
}
export type BackendEnv = ReturnType<typeof parseBackendEnv>;

export function parseWorkerEnv(raw: NodeJS.ProcessEnv = process.env) {
  const n = normalizeOptionalFields(raw, [
    'NODE_ENV',
    'LOG_LEVEL',
    'CUSTOMER_UPLOADS_ENABLED',
    'MALWARE_SCANNER_PROVIDER',
    'WORKER_CONCURRENCY',
    'WORKER_POLL_INTERVAL_MS',
  ]);
  const p = parseSchema(WorkerEnvSchema, n, 'worker');
  return {
    nodeEnv: p.NODE_ENV,
    logLevel: p.LOG_LEVEL as LogLevel,
    customerUploadsEnabled: p.CUSTOMER_UPLOADS_ENABLED,
    malwareScannerProvider: p.MALWARE_SCANNER_PROVIDER,
    mongoUri: p.MONGODB_URI,
    mongoDbName: p.MONGODB_DB_NAME,
    concurrency: p.WORKER_CONCURRENCY,
    pollIntervalMs: p.WORKER_POLL_INTERVAL_MS,
  };
}
export type WorkerEnv = ReturnType<typeof parseWorkerEnv>;

export function parseS3Env(raw: NodeJS.ProcessEnv = process.env) {
  const n = normalizeOptionalFields(raw, ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY']);
  const p = parseSchema(S3EnvSchema, n, 's3');
  return {
    region: p.AWS_REGION,
    bucketName: p.S3_BUCKET_NAME,
    prefix: p.S3_PREFIX,
    accessKeyId: p.AWS_ACCESS_KEY_ID,
    secretAccessKey: p.AWS_SECRET_ACCESS_KEY,
  };
}
export type S3Env = ReturnType<typeof parseS3Env>;

export function parseOptionalS3Env(raw: NodeJS.ProcessEnv = process.env): S3Env | null {
  const hasAny = Boolean(
    optionalTrimmed(raw['AWS_REGION']) ||
    optionalTrimmed(raw['S3_BUCKET_NAME']) ||
    optionalTrimmed(raw['S3_PREFIX']),
  );
  return hasAny ? parseS3Env(raw) : null;
}

export function parseMsg91Env(raw: NodeJS.ProcessEnv = process.env) {
  const p = parseSchema(
    Msg91EnvSchema,
    normalizeOptionalFields(raw, ['MSG91_SENDER_NAME']),
    'msg91',
  );
  return {
    authKey: p.MSG91_AUTH_KEY,
    templateId: p.MSG91_EMAIL_TEMPLATE_ID,
    senderEmail: p.MSG91_SENDER_EMAIL,
    domain: p.MSG91_EMAIL_DOMAIN,
    senderName: p.MSG91_SENDER_NAME,
  };
}
export type Msg91Env = ReturnType<typeof parseMsg91Env>;

export function parseAuthEnv(raw: NodeJS.ProcessEnv = process.env) {
  const n = normalizeOptionalFields(raw, [
    'NODE_ENV',
    'SESSION_TTL_DAYS',
    'OTP_EXPIRY_MINUTES',
    'OTP_MAX_ATTEMPTS',
    'OTP_RESEND_COOLDOWN_SECONDS',
    'COOKIE_SAME_SITE',
  ]);
  const p = parseSchema(AuthEnvSchema, n, 'auth');
  const cookieSameSite: 'lax' | 'none' =
    p.COOKIE_SAME_SITE ?? (p.NODE_ENV === 'production' ? 'none' : 'lax');
  return {
    sessionSecret: p.SESSION_SECRET,
    sessionTtlDays: p.SESSION_TTL_DAYS,
    otpLength: OTP_POLICY.length,
    otpExpiryMinutes: p.OTP_EXPIRY_MINUTES,
    otpMaxAttempts: p.OTP_MAX_ATTEMPTS,
    otpResendCooldownSeconds: p.OTP_RESEND_COOLDOWN_SECONDS,
    cookieSameSite,
    cookieSecure: p.NODE_ENV === 'production' || cookieSameSite === 'none',
  };
}
export type AuthEnv = ReturnType<typeof parseAuthEnv>;

export function parseAdminEnv(raw: NodeJS.ProcessEnv = process.env) {
  const n = normalizeOptionalFields(raw, ['SUPER_ADMIN_EMAILS']);
  const p = parseSchema(
    AdminEnvSchema,
    { SUPER_ADMIN_EMAILS: n['SUPER_ADMIN_EMAILS'] ?? '' },
    'admin',
  );
  const set = new Set(p.SUPER_ADMIN_EMAILS);
  return {
    superAdminEmails: p.SUPER_ADMIN_EMAILS as readonly string[],
    isSuperAdminEmail: (email: string) => set.has(email.trim().toLowerCase()),
  };
}
export type AdminEnv = ReturnType<typeof parseAdminEnv>;

export function parseRazorpayEnv(raw: NodeJS.ProcessEnv = process.env) {
  const n = normalizeOptionalFields(raw, [
    'RAZORPAY_KEY_ID',
    'RAZORPAY_KEY_SECRET',
    'RAZORPAY_WEBHOOK_SECRET',
  ]);
  const p = parseSchema(RazorpayEnvSchema, n, 'razorpay');
  const keyId = p.RAZORPAY_KEY_ID ?? null;
  const keySecret = p.RAZORPAY_KEY_SECRET ?? null;
  const webhookSecret = p.RAZORPAY_WEBHOOK_SECRET ?? null;
  return {
    configured: Boolean(keyId && keySecret),
    webhookConfigured: Boolean(webhookSecret),
    keyId,
    keySecret,
    webhookSecret,
  };
}
export type RazorpayEnv = ReturnType<typeof parseRazorpayEnv>;
