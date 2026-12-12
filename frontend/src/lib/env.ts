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
  NEXT_PUBLIC_APP_URL: OptionalHttpUrlSchema,
  NEXT_PUBLIC_API_BASE_URL: OptionalHttpUrlSchema,
});

export interface PublicFrontendEnv {
  appUrl?: string;
  apiBaseUrl?: string;
}

/**
 * Validates public Next.js runtime environment variables without requiring server secrets.
 */
export function getPublicFrontendEnv(
  raw: Record<string, string | undefined> = {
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
  if (result.data.NEXT_PUBLIC_APP_URL) out.appUrl = result.data.NEXT_PUBLIC_APP_URL;
  if (result.data.NEXT_PUBLIC_API_BASE_URL) out.apiBaseUrl = result.data.NEXT_PUBLIC_API_BASE_URL;
  return out;
}
