import fs from 'node:fs';
import path from 'node:path';
import { OTP_POLICY, SESSION_POLICY } from '@printdesk/contracts';
import { z } from 'zod';
import { AppError } from './errors.js';
import type { LogLevel } from './logger.js';

const NodeEnvSchema = z.enum(['development', 'test', 'production']).default('development');
const LogLevelSchema = z.enum(['debug', 'info', 'warn', 'error']).default('info');
const NonEmptyStringSchema = z.string().trim().min(1);
const MongoUriSchema = z
  .string()
  .trim()
  .refine((val) => /^mongodb(?:\+srv)?:\/\/.+/.test(val), {
    message: 'must start with mongodb:// or mongodb+srv://',
  });
const CloudinaryFolderSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{1,64}(?:\/[a-zA-Z0-9_-]{1,64})*$/, {
    message: 'must be a valid Cloudinary folder path',
  });
const BooleanFlagSchema = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((val) => val === 'true' || val === '1');

function configError(message: string): AppError {
  return new AppError({
    code: 'INTERNAL_ERROR',
    statusCode: 500,
    message,
    publicMessage: 'Server configuration error',
  });
}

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

function parseOrigins(raw: string): string[] {
  const origins = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  for (const origin of origins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw configError('Invalid FRONTEND_ORIGIN URL entry');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw configError('FRONTEND_ORIGIN must use http or https protocol');
    }
  }
  return origins;
}

const BackendEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  LOG_LEVEL: LogLevelSchema,
  BACKEND_PORT: z.coerce.number().int().min(1).max(65535),
  FRONTEND_ORIGIN: NonEmptyStringSchema.transform(parseOrigins).refine((arr) => arr.length > 0, {
    message: 'must contain at least one origin',
  }),
  TRUST_PROXY: BooleanFlagSchema,
  MONGODB_URI: MongoUriSchema,
  MONGODB_DB_NAME: NonEmptyStringSchema,
});

export function parseBackendEnv(raw: NodeJS.ProcessEnv = process.env) {
  const normalized = {
    ...normalizeOptionalFields(raw, ['NODE_ENV', 'LOG_LEVEL', 'TRUST_PROXY']),
    BACKEND_PORT: optionalTrimmed(raw['BACKEND_PORT']) ?? optionalTrimmed(raw['PORT']),
  };
  const p = parseSchema(BackendEnvSchema, normalized, 'backend');
  return {
    nodeEnv: p.NODE_ENV,
    logLevel: p.LOG_LEVEL as LogLevel,
    port: p.BACKEND_PORT,
    frontendOrigins: p.FRONTEND_ORIGIN,
    trustProxy: p.TRUST_PROXY,
    mongoUri: p.MONGODB_URI,
    mongoDbName: p.MONGODB_DB_NAME,
  };
}
export type BackendEnv = ReturnType<typeof parseBackendEnv>;

const WorkerEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  LOG_LEVEL: LogLevelSchema,
  MONGODB_URI: MongoUriSchema,
  MONGODB_DB_NAME: NonEmptyStringSchema,
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(2),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(1000).max(300000).default(5000),
});

export function parseWorkerEnv(raw: NodeJS.ProcessEnv = process.env) {
  const n = normalizeOptionalFields(raw, [
    'NODE_ENV',
    'LOG_LEVEL',
    'WORKER_CONCURRENCY',
    'WORKER_POLL_INTERVAL_MS',
  ]);
  const p = parseSchema(WorkerEnvSchema, n, 'worker');
  return {
    nodeEnv: p.NODE_ENV,
    logLevel: p.LOG_LEVEL as LogLevel,
    mongoUri: p.MONGODB_URI,
    mongoDbName: p.MONGODB_DB_NAME,
    concurrency: p.WORKER_CONCURRENCY,
    pollIntervalMs: p.WORKER_POLL_INTERVAL_MS,
  };
}
export type WorkerEnv = ReturnType<typeof parseWorkerEnv>;

const CloudinaryEnvSchema = z.object({
  CLOUDINARY_CLOUD_NAME: NonEmptyStringSchema,
  CLOUDINARY_API_KEY: NonEmptyStringSchema,
  CLOUDINARY_API_SECRET: NonEmptyStringSchema,
  CLOUDINARY_FOLDER: CloudinaryFolderSchema,
});

export function parseCloudinaryEnv(raw: NodeJS.ProcessEnv = process.env) {
  const p = parseSchema(CloudinaryEnvSchema, raw, 'cloudinary');
  return {
    cloudName: p.CLOUDINARY_CLOUD_NAME,
    apiKey: p.CLOUDINARY_API_KEY,
    apiSecret: p.CLOUDINARY_API_SECRET,
    folder: p.CLOUDINARY_FOLDER,
  };
}
export type CloudinaryEnv = ReturnType<typeof parseCloudinaryEnv>;

const Msg91EnvSchema = z.object({
  MSG91_AUTH_KEY: NonEmptyStringSchema,
  MSG91_EMAIL_TEMPLATE_ID: NonEmptyStringSchema,
  MSG91_SENDER_EMAIL: z.email(),
  MSG91_EMAIL_DOMAIN: NonEmptyStringSchema,
  MSG91_SENDER_NAME: NonEmptyStringSchema.default('PrintDesk'),
});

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

const AuthEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  SESSION_SECRET: z.string().trim().min(32),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(SESSION_POLICY.ttlDays),
  OTP_EXPIRY_MINUTES: z.coerce.number().int().min(1).max(30).default(OTP_POLICY.expiryMinutes),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(OTP_POLICY.maxAttempts),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce
    .number()
    .int()
    .min(15)
    .max(300)
    .default(OTP_POLICY.resendCooldownSeconds),
  COOKIE_SAME_SITE: z.enum(['lax', 'none']).optional(),
});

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
