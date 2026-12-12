import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ApiErrorSchema,
  createPaginatedResponseSchema,
  DEFAULT_FILE_EXPIRY_HOURS,
  DEFERRED_FILE_FORMAT_GROUPS,
  HealthResponseSchema,
  LAYOUT_PRINT_STATUSES,
  LayoutPrintStatusSchema,
  ORDER_STATUSES,
  OrderStatusSchema,
  PaginationQuerySchema,
  READINESS_ROUTE_PATH,
  ReadinessResponseSchema,
  TARGET_V1_FILE_EXTENSIONS,
  TargetV1FileExtensionSchema,
} from '../index.js';

describe('PrintDesk shared contracts', () => {
  it('validates approved order and layout statuses', () => {
    expect(ORDER_STATUSES).toEqual(['RECEIVED', 'IN_PROGRESS', 'READY_FOR_PICKUP', 'COLLECTED']);
    expect(OrderStatusSchema.parse('RECEIVED')).toBe('RECEIVED');
    expect(() => OrderStatusSchema.parse('ARCHIVED')).toThrow();

    expect(LAYOUT_PRINT_STATUSES).toEqual(['PENDING_PRINT', 'PRINTED']);
    expect(LayoutPrintStatusSchema.parse('PENDING_PRINT')).toBe('PENDING_PRINT');
    expect(() => LayoutPrintStatusSchema.parse('DRAFT')).toThrow();
  });

  it('defines default file expiry and V1 target file extensions', () => {
    expect(DEFAULT_FILE_EXPIRY_HOURS).toBe(24);
    expect(TARGET_V1_FILE_EXTENSIONS).toContain('pdf');
    expect(TargetV1FileExtensionSchema.parse('heic')).toBe('heic');
    expect(() => TargetV1FileExtensionSchema.parse('exe')).toThrow();
    expect(DEFERRED_FILE_FORMAT_GROUPS).toContain('office_documents');
  });

  it('validates shared API error, pagination, and health schemas', () => {
    expect(
      ApiErrorSchema.parse({
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
      }),
    ).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Invalid request payload',
    });

    expect(PaginationQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(() => PaginationQuerySchema.parse({ page: 0, limit: 101 })).toThrow();

    const paginatedStrings = createPaginatedResponseSchema(z.string());
    expect(
      paginatedStrings.parse({
        items: ['order-1'],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      }),
    ).toHaveProperty('items', ['order-1']);

    expect(
      HealthResponseSchema.parse({
        status: 'ok',
        service: 'backend',
        timestamp: '2026-12-12T03:15:00.000Z',
      }).service,
    ).toBe('backend');

    expect(READINESS_ROUTE_PATH).toBe('/health/ready');
    expect(
      ReadinessResponseSchema.parse({
        status: 'ready',
        service: 'backend',
        timestamp: '2026-12-12T03:15:00.000Z',
        checks: { database: 'up' },
      }).checks.database,
    ).toBe('up');
    expect(() =>
      ApiErrorSchema.parse({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Database unavailable',
      }),
    ).not.toThrow();
  });
});
