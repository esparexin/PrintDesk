import { EmailSchema, OTP_POLICY, SESSION_POLICY } from '@printdesk/contracts';
import { z } from 'zod';
import { AppError } from './errors.js';

export const NodeEnvSchema = z.enum(['development', 'test', 'production']).default('development');
export const LogLevelSchema = z.enum(['debug', 'info', 'warn', 'error']).default('info');
export const NonEmptyStringSchema = z.string().trim().min(1);

export const MongoUriSchema = z
  .string()
  .trim()
  .refine((val) => /^mongodb(?:\+srv)?:\/\/.+/.test(val), {
    message: 'must start with mongodb:// or mongodb+srv://',
  });

const S3BucketNameSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, {
    message: 'must be a valid S3 bucket name',
  });

const S3RegionSchema = z
  .string()
  .trim()
  .regex(/^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/, {
    message: 'must be a valid AWS region',
  });

const S3PrefixSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{1,64}(?:\/[a-zA-Z0-9_-]{1,64})*$/, {
    message: 'must be a valid S3 object prefix',
  })
  .refine((val) => !val.split('/').includes('branding'), {
    message: 'must not target permanent branding prefix',
  });

export const BooleanFlagSchema = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((val) => val === 'true' || val === '1');

export function configError(message: string): AppError {
  return new AppError({
    code: 'INTERNAL_ERROR',
    statusCode: 500,
    message,
    publicMessage: 'Server configuration error',
  });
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

export const MalwareScannerProviderSchema = z
  .enum(['none', 'validation_only', 'unconfigured', 'guardduty_s3'])
  .default('none');

export const BackendEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  LOG_LEVEL: LogLevelSchema,
  BACKEND_PORT: z.coerce.number().int().min(1).max(65535),
  FRONTEND_ORIGIN: NonEmptyStringSchema.transform(parseOrigins).refine((arr) => arr.length > 0, {
    message: 'must contain at least one origin',
  }),
  TRUST_PROXY: BooleanFlagSchema,
  CUSTOMER_UPLOADS_ENABLED: BooleanFlagSchema,
  MALWARE_SCANNER_PROVIDER: MalwareScannerProviderSchema,
  MONGODB_URI: MongoUriSchema,
  MONGODB_DB_NAME: NonEmptyStringSchema,
});

export const WorkerEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  LOG_LEVEL: LogLevelSchema,
  CUSTOMER_UPLOADS_ENABLED: BooleanFlagSchema,
  MALWARE_SCANNER_PROVIDER: MalwareScannerProviderSchema,
  MONGODB_URI: MongoUriSchema,
  MONGODB_DB_NAME: NonEmptyStringSchema,
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(2),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(1000).max(300000).default(5000),
});

export const S3EnvSchema = z
  .object({
    AWS_REGION: S3RegionSchema,
    S3_BUCKET_NAME: S3BucketNameSchema,
    S3_PREFIX: S3PrefixSchema,
    AWS_ACCESS_KEY_ID: z.string().optional(),
    AWS_SECRET_ACCESS_KEY: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    const hasKeyId = Boolean(val.AWS_ACCESS_KEY_ID);
    const hasSecret = Boolean(val.AWS_SECRET_ACCESS_KEY);
    if (hasKeyId !== hasSecret) {
      ctx.addIssue({
        code: 'custom',
        path: [hasKeyId ? 'AWS_SECRET_ACCESS_KEY' : 'AWS_ACCESS_KEY_ID'],
        message:
          'AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must both be provided or both omitted',
      });
    }
  });

export const Msg91EnvSchema = z.object({
  MSG91_AUTH_KEY: NonEmptyStringSchema,
  MSG91_EMAIL_TEMPLATE_ID: NonEmptyStringSchema,
  MSG91_SENDER_EMAIL: z.email(),
  MSG91_EMAIL_DOMAIN: NonEmptyStringSchema,
  MSG91_SENDER_NAME: NonEmptyStringSchema.default('PrintDesk'),
});

export const AuthEnvSchema = z.object({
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

export function parseEmailAllowlist(raw: string): string[] {
  const entries = raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
  const out: string[] = [];
  for (const entry of entries) {
    const parsed = EmailSchema.safeParse(entry);
    if (!parsed.success) throw configError('Invalid SUPER_ADMIN_EMAILS email entry');
    if (!out.includes(parsed.data)) out.push(parsed.data);
  }
  return out;
}

export const AdminEnvSchema = z.object({
  SUPER_ADMIN_EMAILS: z.string().default('').transform(parseEmailAllowlist),
});

export const RazorpayEnvSchema = z
  .object({
    RAZORPAY_KEY_ID: z.string().optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    const hasKeyId = Boolean(val.RAZORPAY_KEY_ID);
    const hasSecret = Boolean(val.RAZORPAY_KEY_SECRET);
    if (hasKeyId !== hasSecret) {
      ctx.addIssue({
        code: 'custom',
        path: [hasKeyId ? 'RAZORPAY_KEY_SECRET' : 'RAZORPAY_KEY_ID'],
        message: 'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must both be provided or both omitted',
      });
    }
  });
