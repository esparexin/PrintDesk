import { z } from 'zod';

export const HEALTH_ROUTE_PATH = '/health' as const;
export const READINESS_ROUTE_PATH = '/health/ready' as const;

export const BASE_ERROR_CODES = [
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'CONFLICT',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'RATE_LIMITED',
  'SERVICE_UNAVAILABLE',
  'INTERNAL_ERROR',
] as const;

export const ErrorCodeSchema = z.enum(BASE_ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ApiErrorSchema = z.object({
  code: ErrorCodeSchema,
  message: z.string().min(1),
  requestId: z.string().min(1).optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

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
