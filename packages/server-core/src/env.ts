import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { AppError } from './errors.js';
import type { LogLevel } from './logger.js';

const NodeEnvSchema = z.enum(['development', 'test', 'production']).default('development');
const LogLevelSchema = z.enum(['debug', 'info', 'warn', 'error']).default('info');

const MongoUriSchema = z
  .string()
  .trim()
  .refine((val) => /^mongodb(?:\+srv)?:\/\/.+/.test(val), {
    message: 'must start with mongodb:// or mongodb+srv://',
  });

const NonEmptyStringSchema = z.string().trim().min(1);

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

function optionalTrimmed(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function normalizeOptionalFields(
  raw: Record<string, string | undefined>,
  keys: readonly string[],
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = { ...raw };
  for (const key of keys) {
    out[key] = optionalTrimmed(raw[key]);
  }
  return out;
}

/**
 * Loads the monorepo root .env file during local development without overriding existing env vars.
 */
export function loadRootEnv(startDir: string = process.cwd()): string | null {
  const nodeEnv = optionalTrimmed(process.env['NODE_ENV']);
  if (nodeEnv === 'production' || nodeEnv === 'test') {
    return null;
  }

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
  throw new AppError({
    code: 'INTERNAL_ERROR',
    statusCode: 500,
    message: `Invalid ${scope} environment configuration for: ${fields.join(', ')}`,
    publicMessage: 'Server configuration error',
  });
}

function parseOrigins(raw: string): string[] {
  const origins = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  if (origins.length === 0) return [];
  for (const origin of origins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new AppError({
        code: 'INTERNAL_ERROR',
        statusCode: 500,
        message: 'Invalid FRONTEND_ORIGIN URL entry',
        publicMessage: 'Server configuration error',
      });
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new AppError({
        code: 'INTERNAL_ERROR',
        statusCode: 500,
        message: 'FRONTEND_ORIGIN must use http or https protocol',
        publicMessage: 'Server configuration error',
      });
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

export interface BackendEnv {
  nodeEnv: 'development' | 'test' | 'production';
  logLevel: LogLevel;
  port: number;
  frontendOrigins: string[];
  trustProxy: boolean;
  mongoUri: string;
  mongoDbName: string;
}

export function parseBackendEnv(raw: NodeJS.ProcessEnv = process.env): BackendEnv {
  const normalized = {
    ...normalizeOptionalFields(raw, ['NODE_ENV', 'LOG_LEVEL', 'TRUST_PROXY']),
    BACKEND_PORT: optionalTrimmed(raw['BACKEND_PORT']) ?? optionalTrimmed(raw['PORT']),
  };
  const parsed = parseSchema(BackendEnvSchema, normalized, 'backend');
  return {
    nodeEnv: parsed.NODE_ENV,
    logLevel: parsed.LOG_LEVEL,
    port: parsed.BACKEND_PORT,
    frontendOrigins: parsed.FRONTEND_ORIGIN,
    trustProxy: parsed.TRUST_PROXY,
    mongoUri: parsed.MONGODB_URI,
    mongoDbName: parsed.MONGODB_DB_NAME,
  };
}

const WorkerEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  LOG_LEVEL: LogLevelSchema,
  MONGODB_URI: MongoUriSchema,
  MONGODB_DB_NAME: NonEmptyStringSchema,
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(2),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(1000).max(300000).default(5000),
});

export interface WorkerEnv {
  nodeEnv: 'development' | 'test' | 'production';
  logLevel: LogLevel;
  mongoUri: string;
  mongoDbName: string;
  concurrency: number;
  pollIntervalMs: number;
}

export function parseWorkerEnv(raw: NodeJS.ProcessEnv = process.env): WorkerEnv {
  const normalized = normalizeOptionalFields(raw, [
    'NODE_ENV',
    'LOG_LEVEL',
    'WORKER_CONCURRENCY',
    'WORKER_POLL_INTERVAL_MS',
  ]);
  const parsed = parseSchema(WorkerEnvSchema, normalized, 'worker');
  return {
    nodeEnv: parsed.NODE_ENV,
    logLevel: parsed.LOG_LEVEL,
    mongoUri: parsed.MONGODB_URI,
    mongoDbName: parsed.MONGODB_DB_NAME,
    concurrency: parsed.WORKER_CONCURRENCY,
    pollIntervalMs: parsed.WORKER_POLL_INTERVAL_MS,
  };
}

const CloudinaryEnvSchema = z.object({
  CLOUDINARY_CLOUD_NAME: NonEmptyStringSchema,
  CLOUDINARY_API_KEY: NonEmptyStringSchema,
  CLOUDINARY_API_SECRET: NonEmptyStringSchema,
  CLOUDINARY_FOLDER: CloudinaryFolderSchema,
});

export interface CloudinaryEnv {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

export function parseCloudinaryEnv(raw: NodeJS.ProcessEnv = process.env): CloudinaryEnv {
  const parsed = parseSchema(CloudinaryEnvSchema, raw, 'cloudinary');
  return {
    cloudName: parsed.CLOUDINARY_CLOUD_NAME,
    apiKey: parsed.CLOUDINARY_API_KEY,
    apiSecret: parsed.CLOUDINARY_API_SECRET,
    folder: parsed.CLOUDINARY_FOLDER,
  };
}

const Msg91EnvSchema = z.object({
  MSG91_AUTH_KEY: NonEmptyStringSchema,
  MSG91_EMAIL_TEMPLATE_ID: NonEmptyStringSchema,
  MSG91_SENDER_EMAIL: z.email(),
  MSG91_EMAIL_DOMAIN: NonEmptyStringSchema,
  MSG91_SENDER_NAME: NonEmptyStringSchema.default('PrintDesk'),
});

export interface Msg91Env {
  authKey: string;
  templateId: string;
  senderEmail: string;
  domain: string;
  senderName: string;
}

export function parseMsg91Env(raw: NodeJS.ProcessEnv = process.env): Msg91Env {
  const parsed = parseSchema(
    Msg91EnvSchema,
    normalizeOptionalFields(raw, ['MSG91_SENDER_NAME']),
    'msg91',
  );
  return {
    authKey: parsed.MSG91_AUTH_KEY,
    templateId: parsed.MSG91_EMAIL_TEMPLATE_ID,
    senderEmail: parsed.MSG91_SENDER_EMAIL,
    domain: parsed.MSG91_EMAIL_DOMAIN,
    senderName: parsed.MSG91_SENDER_NAME,
  };
}
