import type { ZodType } from 'zod';
import { extractZodFieldErrors } from '@printdesk/contracts';

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; message: string; fieldErrors: Record<string, string> };

/**
 * Validates client form payloads against authoritative shared Zod contracts.
 */
export function validateWithSchema<T>(
  schema: ZodType<T>,
  rawInput: unknown,
  fallbackMessage = 'Please check the highlighted field.',
): ValidationResult<T> {
  const parsed = schema.safeParse(rawInput);
  if (parsed.success) {
    return { success: true, data: parsed.data };
  }

  const fieldErrors = extractZodFieldErrors(parsed.error.issues);

  return {
    success: false,
    message: parsed.error.issues[0]?.message ?? fallbackMessage,
    fieldErrors,
  };
}
