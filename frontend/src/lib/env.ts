import { z } from 'zod';

const OptionalHttpUrlSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine(
    (value) => {
      if (!value) return true;
      try {
        const url = new URL(value);
        return url.protocol === 'http:' || url.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'must be a valid http or https URL' },
  );

const PublicFrontendEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).optional(),
  NEXT_PUBLIC_APP_URL: OptionalHttpUrlSchema,
  NEXT_PUBLIC_API_BASE_URL: OptionalHttpUrlSchema,
});

export interface PublicFrontendEnv {
  nodeEnv?: 'development' | 'test' | 'production';
  appUrl?: string;
  apiBaseUrl?: string;
}

/**
 * Normalizes API base origin and strips any redundant /api/v1 suffix so route constants compose cleanly.
 */
function normalizeApiBaseUrl(rawUrl: string): string {
  return rawUrl.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
}

/**
 * Validates public Next.js runtime environment variables without requiring server secrets.
 */
export function getPublicFrontendEnv(
  raw: Record<string, string | undefined> = {
    NODE_ENV: process.env['NODE_ENV'],
    NEXT_PUBLIC_APP_URL: process.env['NEXT_PUBLIC_APP_URL'],
    NEXT_PUBLIC_API_BASE_URL: process.env['NEXT_PUBLIC_API_BASE_URL'],
  },
): PublicFrontendEnv {
  const result = PublicFrontendEnvSchema.safeParse(raw);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.') || 'root'))];
    throw new Error(`Invalid public frontend environment configuration: ${fields.join(', ')}`);
  }
  const out: PublicFrontendEnv = {};
  if (result.data.NODE_ENV) out.nodeEnv = result.data.NODE_ENV;
  if (result.data.NEXT_PUBLIC_APP_URL) {
    out.appUrl = result.data.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  }
  if (result.data.NEXT_PUBLIC_API_BASE_URL) {
    out.apiBaseUrl = normalizeApiBaseUrl(result.data.NEXT_PUBLIC_API_BASE_URL);
  }
  return out;
}
