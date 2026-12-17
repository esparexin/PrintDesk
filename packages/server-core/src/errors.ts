import type { ZodType } from 'zod';
import {
  ApiErrorSchema,
  extractZodFieldErrors,
  HTTP_ERROR_STATUS_MAP,
  type ApiError,
  type ApiErrorFieldErrors,
  type ErrorCode,
} from '@printdesk/contracts';

export interface AppErrorOptions {
  code: ErrorCode;
  statusCode: number;
  message: string;
  publicMessage?: string;
  fieldErrors?: ApiErrorFieldErrors | undefined;
  retryAfterSeconds?: number | undefined;
  cause?: unknown;
}

/**
 * Centralized operational error separating internal diagnostics from safe public API output.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly publicMessage: string;
  readonly fieldErrors?: ApiErrorFieldErrors | undefined;
  readonly retryAfterSeconds?: number | undefined;

  constructor(options: AppErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.publicMessage = options.publicMessage ?? options.message;
    this.fieldErrors = options.fieldErrors;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function createValidationError(
  message: string,
  cause?: unknown,
  fieldErrors?: ApiErrorFieldErrors,
): AppError {
  return new AppError({
    code: 'VALIDATION_ERROR',
    statusCode: 400,
    message,
    fieldErrors,
    cause,
  });
}

export function createForbiddenError(message: string): AppError {
  return new AppError({
    code: 'FORBIDDEN',
    statusCode: 403,
    message,
  });
}

export function createUnauthorizedError(message = 'Authentication required'): AppError {
  return new AppError({
    code: 'UNAUTHORIZED',
    statusCode: 401,
    message,
  });
}

export function createNotFoundError(message = 'Resource not found'): AppError {
  return new AppError({
    code: 'NOT_FOUND',
    statusCode: 404,
    message,
  });
}

export function createMethodNotAllowedError(message = 'HTTP method not allowed'): AppError {
  return new AppError({
    code: 'METHOD_NOT_ALLOWED',
    statusCode: 405,
    message,
  });
}

export function createConflictError(message: string): AppError {
  return new AppError({
    code: 'CONFLICT',
    statusCode: 409,
    message,
  });
}

export function createPayloadTooLargeError(
  message = 'Request payload exceeds the allowed limit',
): AppError {
  return new AppError({
    code: 'PAYLOAD_TOO_LARGE',
    statusCode: 413,
    message,
  });
}

export function createUnprocessableEntityError(
  message: string,
  fieldErrors?: ApiErrorFieldErrors,
): AppError {
  return new AppError({
    code: 'UNPROCESSABLE_ENTITY',
    statusCode: 422,
    message,
    fieldErrors,
  });
}

export function createBadGatewayError(
  message = 'Upstream asset transfer failed',
  publicMessage = HTTP_ERROR_STATUS_MAP[502]?.defaultMessage ?? 'Upstream service failed',
  cause?: unknown,
): AppError {
  return new AppError({
    code: 'BAD_GATEWAY',
    statusCode: 502,
    message,
    publicMessage,
    cause,
  });
}

export function createServiceUnavailableError(
  message: string,
  publicMessage = 'Service temporarily unavailable',
  cause?: unknown,
): AppError {
  return new AppError({
    code: 'SERVICE_UNAVAILABLE',
    statusCode: 503,
    message,
    publicMessage,
    cause,
  });
}

export function createRateLimitedError(
  message: string,
  publicMessage = 'Too many requests; please try again shortly',
  cause?: unknown,
  retryAfterSeconds?: number,
): AppError {
  return new AppError({
    code: 'RATE_LIMITED',
    statusCode: 429,
    message,
    publicMessage,
    retryAfterSeconds,
    cause,
  });
}

function normalizeUnknownHttpError(error: unknown): AppError | null {
  if (typeof error !== 'object' || error === null) return null;
  const errRecord = error as { type?: unknown; status?: unknown; statusCode?: unknown };
  const rawStatus =
    typeof errRecord.status === 'number'
      ? errRecord.status
      : typeof errRecord.statusCode === 'number'
        ? errRecord.statusCode
        : undefined;

  if (errRecord.type === 'entity.too.large' || rawStatus === 413) {
    return createPayloadTooLargeError();
  }
  if (
    errRecord.type === 'entity.parse.failed' ||
    (error instanceof SyntaxError && rawStatus === 400)
  ) {
    return createValidationError('Invalid JSON request body', error);
  }
  return null;
}

/**
 * Maps any thrown value into a sanitized HTTP status and shared ApiError payload.
 */
export function toPublicErrorResponse(
  error: unknown,
  requestId?: string,
): { statusCode: number; body: ApiError } {
  const resolved = error instanceof AppError ? error : normalizeUnknownHttpError(error);
  const statusCode = resolved ? resolved.statusCode : 500;
  const code: ErrorCode = resolved ? resolved.code : 'INTERNAL_ERROR';
  const message = resolved ? resolved.publicMessage : 'An unexpected internal error occurred';

  const payload: Record<string, unknown> = { code, message };
  if (requestId) payload['requestId'] = requestId;
  if (resolved?.fieldErrors && Object.keys(resolved.fieldErrors).length > 0) {
    payload['fieldErrors'] = resolved.fieldErrors;
  }
  if (typeof resolved?.retryAfterSeconds === 'number' && resolved.retryAfterSeconds > 0) {
    payload['retryAfterSeconds'] = resolved.retryAfterSeconds;
  }

  const body = ApiErrorSchema.parse(payload);
  return { statusCode, body };
}

/**
 * Validates raw input against a shared Zod schema and throws a sanitized 400 AppError with field errors on failure.
 */
export function parseWithSchema<T>(schema: ZodType<T>, rawInput: unknown): T {
  const result = schema.safeParse(rawInput);
  if (!result.success) {
    const fieldErrors = extractZodFieldErrors(result.error.issues);
    const firstIssue = result.error.issues[0]?.message ?? 'Invalid request input';
    throw createValidationError(
      firstIssue,
      result.error,
      Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
    );
  }
  return result.data;
}
