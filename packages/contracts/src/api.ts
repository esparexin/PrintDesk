import { z } from 'zod';

export const HEALTH_ROUTE_PATH = '/health' as const;
export const READINESS_ROUTE_PATH = '/health/ready' as const;

export const BASE_ERROR_CODES = [
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'METHOD_NOT_ALLOWED',
  'CONFLICT',
  'EXPIRED',
  'PAYLOAD_TOO_LARGE',
  'UNPROCESSABLE_ENTITY',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'RATE_LIMITED',
  'BAD_GATEWAY',
  'SERVICE_UNAVAILABLE',
  'GATEWAY_TIMEOUT',
  'INTERNAL_ERROR',
] as const;

export const ErrorCodeSchema = z.enum(BASE_ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export interface HttpErrorDescriptor {
  status: number;
  code: ErrorCode;
  defaultMessage: string;
}

/**
 * Authoritative HTTP status to ErrorCode and sanitized fallback message table.
 */
export const HTTP_ERROR_STATUS_MAP: Readonly<Record<number, HttpErrorDescriptor>> = {
  400: {
    status: 400,
    code: 'VALIDATION_ERROR',
    defaultMessage: 'Invalid request input.',
  },
  401: {
    status: 401,
    code: 'UNAUTHORIZED',
    defaultMessage: 'Your session is not authorized for this action.',
  },
  403: {
    status: 403,
    code: 'FORBIDDEN',
    defaultMessage: 'Access to this request is restricted.',
  },
  404: {
    status: 404,
    code: 'NOT_FOUND',
    defaultMessage: 'Requested PrintDesk resource was not found.',
  },
  405: {
    status: 405,
    code: 'METHOD_NOT_ALLOWED',
    defaultMessage: 'HTTP method is not allowed for this endpoint.',
  },
  409: {
    status: 409,
    code: 'CONFLICT',
    defaultMessage: 'Request conflicts with the current resource state.',
  },
  410: {
    status: 410,
    code: 'EXPIRED',
    defaultMessage: 'This link or upload session has expired.',
  },
  413: {
    status: 413,
    code: 'PAYLOAD_TOO_LARGE',
    defaultMessage: 'Request payload exceeds the allowed limit.',
  },
  422: {
    status: 422,
    code: 'UNPROCESSABLE_ENTITY',
    defaultMessage: 'Request could not be processed.',
  },
  429: {
    status: 429,
    code: 'RATE_LIMITED',
    defaultMessage: 'Too many requests. Please wait a moment and try again.',
  },
  500: {
    status: 500,
    code: 'INTERNAL_ERROR',
    defaultMessage: 'An unexpected internal error occurred.',
  },
  502: {
    status: 502,
    code: 'BAD_GATEWAY',
    defaultMessage:
      'PrintDesk server is starting up or restarting. Please try again in a few seconds.',
  },
  503: {
    status: 503,
    code: 'SERVICE_UNAVAILABLE',
    defaultMessage: 'PrintDesk service is temporarily unavailable. Please try again.',
  },
  504: {
    status: 504,
    code: 'GATEWAY_TIMEOUT',
    defaultMessage: 'PrintDesk server took too long to respond while waking up. Please try again.',
  },
};

export const ApiErrorFieldErrorsSchema = z.record(z.string().min(1), z.string().min(1));
export type ApiErrorFieldErrors = z.infer<typeof ApiErrorFieldErrorsSchema>;

export const ApiErrorSchema = z.object({
  code: ErrorCodeSchema,
  message: z.string().min(1),
  requestId: z.string().min(1).optional(),
  fieldErrors: ApiErrorFieldErrorsSchema.optional(),
  retryAfterSeconds: z.number().int().positive().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

/**
 * Extracts normalized dot-path field errors from Zod issues without leaking internal stack data.
 */
export function extractZodFieldErrors(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): ApiErrorFieldErrors {
  const fieldErrors: ApiErrorFieldErrors = {};
  for (const issue of issues) {
    const segments: string[] = [];
    for (const part of issue.path) {
      if (typeof part === 'number') break;
      if (typeof part === 'string' && part.length > 0) segments.push(part);
    }
    const key = segments.length > 0 ? segments.join('.') : 'form';
    if (!fieldErrors[key] && issue.message.trim().length > 0) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const PaginationMetaSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1).max(100),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

/** Builds consistent pagination metadata from page, limit, and total count. */
export function createPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

/**
 * Creates a typed paginated API response schema for a given item schema.
 */
export function createPaginatedResponseSchema<TItem extends z.ZodType>(itemSchema: TItem) {
  return z.object({
    items: z.array(itemSchema),
    pagination: PaginationMetaSchema,
  });
}

export const ServiceNameSchema = z.enum(['frontend', 'backend', 'worker']);
export type ServiceName = z.infer<typeof ServiceNameSchema>;

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: ServiceNameSchema,
  timestamp: z.iso.datetime(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const DependencyStateSchema = z.enum(['up', 'down']);
export type DependencyState = z.infer<typeof DependencyStateSchema>;

export const ReadinessResponseSchema = z.object({
  status: z.enum(['ready', 'not_ready']),
  service: ServiceNameSchema,
  timestamp: z.iso.datetime(),
  checks: z.object({
    database: DependencyStateSchema,
  }),
});
export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;
