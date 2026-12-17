import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ApiErrorSchema,
  ASSET_SCAN_STATUSES,
  AssetScanStatusSchema,
  AUTH_ROUTES,
  AuthSessionResponseSchema,
  buildPublicShopPath,
  buildPublicShopUrl,
  canInviteOrPromoteRole,
  canRegisterOwnedShop,
  computeOrderExpiryFromCompletion,
  countOwnedShops,
  CreateShopSchema,
  createPaginatedResponseSchema,
  DEFAULT_FILE_EXPIRY_HOURS,
  DEFERRED_FILE_FORMAT_GROUPS,
  EmailSchema,
  extractZodFieldErrors,
  FILE_UPLOAD_POLICY,
  HealthResponseSchema,
  HTTP_ERROR_STATUS_MAP,
  LAYOUT_PRINT_STATUSES,
  LayoutPrintStatusSchema,
  LogoutResponseSchema,
  ORDER_ASSET_STAGES,
  OrderAssetStageSchema,
  ORDER_STATUSES,
  OrderStatusSchema,
  OTP_POLICY,
  OtpCodeSchema,
  PaginationQuerySchema,
  PublicShopDtoSchema,
  RazorpayWebhookResponseSchema,
  READINESS_ROUTE_PATH,
  ReadinessResponseSchema,
  RequestOtpSchema,
  SESSION_POLICY,
  SHOP_ROUTES,
  ShopSlugSchema,
  TARGET_V1_FILE_EXTENSIONS,
  TargetV1FileExtensionSchema,
  USER_ROLES,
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
    expect(ORDER_ASSET_STAGES).toEqual(['originals', 'previews', 'additional', 'outputs']);
    expect(OrderAssetStageSchema.parse('originals')).toBe('originals');
    expect(ASSET_SCAN_STATUSES).toEqual([
      'PENDING_SCAN',
      'VALIDATED',
      'CLEAN',
      'INFECTED',
      'FAILED',
    ]);
    expect(AssetScanStatusSchema.parse('VALIDATED')).toBe('VALIDATED');
    expect(AssetScanStatusSchema.parse('CLEAN')).toBe('CLEAN');
    expect(FILE_UPLOAD_POLICY.maxPresignedUploadTtlSeconds).toBe(300);

    const completedAt = new Date('2026-12-12T10:00:00.000Z');
    expect(computeOrderExpiryFromCompletion(completedAt).toISOString()).toBe(
      '2026-12-13T10:00:00.000Z',
    );
    expect(computeOrderExpiryFromCompletion(completedAt, 6).toISOString()).toBe(
      '2026-12-12T16:00:00.000Z',
    );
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

    expect(
      ApiErrorSchema.parse({
        code: 'VALIDATION_ERROR',
        message: 'Invalid profile details',
        requestId: 'req-42',
        fieldErrors: { 'address.pinCode': 'Enter a valid 6-digit PIN code' },
        retryAfterSeconds: 30,
      }),
    ).toMatchObject({
      code: 'VALIDATION_ERROR',
      fieldErrors: { 'address.pinCode': 'Enter a valid 6-digit PIN code' },
      retryAfterSeconds: 30,
    });

    for (const status of [400, 401, 403, 404, 405, 409, 410, 413, 422, 429, 500, 502, 503, 504]) {
      expect(HTTP_ERROR_STATUS_MAP[status]).toMatchObject({ status });
    }

    expect(
      extractZodFieldErrors([
        { path: ['address', 'pinCode'], message: 'Bad PIN' },
        { path: ['files', 0, 'sizeBytes'], message: 'File too large' },
        { path: [], message: 'Missing fields' },
      ]),
    ).toEqual({
      'address.pinCode': 'Bad PIN',
      files: 'File too large',
      form: 'Missing fields',
    });
  });

  it('validates auth, OTP, session, and shop contracts', () => {
    expect(USER_ROLES).toEqual(['OWNER', 'OPERATOR']);
    expect(OTP_POLICY).toEqual({
      length: 6,
      expiryMinutes: 10,
      maxAttempts: 5,
      resendCooldownSeconds: 60,
    });
    expect(SESSION_POLICY.ttlDays).toBe(7);
    expect(AUTH_ROUTES.requestOtp).toBe('/api/v1/auth/otp/request');
    expect(SHOP_ROUTES.publicBySlug).toBe('/api/v1/public/shops/:shopSlug');

    expect(EmailSchema.parse('  Owner@PrintDesk.Example ')).toBe('owner@printdesk.example');
    expect(OtpCodeSchema.parse('012345')).toBe('012345');
    expect(() => OtpCodeSchema.parse('12ab56')).toThrow();
    expect(RequestOtpSchema.parse({ email: 'TEST@Example.com' }).email).toBe('test@example.com');

    expect(ShopSlugSchema.parse('Quick-Print-01')).toBe('quick-print-01');
    expect(() => ShopSlugSchema.parse('bad slug!')).toThrow();
    expect(CreateShopSchema.parse({ name: 'City Print' }).name).toBe('City Print');
    expect(buildPublicShopPath('city-print')).toBe('/s/city-print');
    expect(buildPublicShopUrl('https://printdesk.vercel.app/', 'city-print')).toBe(
      'https://printdesk.vercel.app/s/city-print',
    );
    expect(
      PublicShopDtoSchema.parse({ name: 'City Print', slug: 'city-print', isActive: true }),
    ).toEqual({ name: 'City Print', slug: 'city-print', isActive: true });

    expect(
      AuthSessionResponseSchema.parse({
        authenticated: false,
        user: null,
        activeShopId: null,
        memberships: [],
        csrfToken: null,
      }).authenticated,
    ).toBe(false);
    expect(LogoutResponseSchema.parse({ ok: true })).toEqual({ ok: true });
    expect(RazorpayWebhookResponseSchema.parse({ received: true, ignored: true })).toEqual({
      received: true,
      ignored: true,
    });
    expect(() =>
      RazorpayWebhookResponseSchema.parse({ received: true, ignored: null, paymentId: null }),
    ).toThrow();

    expect(canRegisterOwnedShop([])).toBe(true);
    expect(canRegisterOwnedShop([{ role: 'OPERATOR' }, { role: 'OPERATOR' }])).toBe(true);
    expect(canRegisterOwnedShop([{ role: 'OWNER' }])).toBe(false);
    expect(canRegisterOwnedShop([{ role: 'OPERATOR' }, { role: 'OWNER' }])).toBe(false);
    expect(countOwnedShops([{ role: 'OPERATOR' }, { role: 'OWNER' }])).toBe(1);
    expect(canInviteOrPromoteRole('OPERATOR')).toBe(true);
    expect(canInviteOrPromoteRole('OWNER')).toBe(false);
  });
});
