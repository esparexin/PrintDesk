import type { ZodType } from 'zod';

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

  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const field = typeof issue.path[0] === 'string' ? issue.path[0] : 'form';
    if (!fieldErrors[field]) {
      fieldErrors[field] = issue.message;
    }
  }

  return {
    success: false,
    message: parsed.error.issues[0]?.message ?? fallbackMessage,
    fieldErrors,
  };
}
