import { describe, expect, it } from 'vitest';
import {
  computeOrderExpiryFromCompletion,
  CreateOrderSchema,
  DEFAULT_FILE_EXPIRY_HOURS,
  extractSupportedFileExtension,
  FILE_EXPIRY_HOURS_OPTIONS,
  FILE_UPLOAD_POLICY,
  formatShopOrderNumber,
  InitUploadSessionSchema,
  ORDER_ROUTES,
  ORDER_SSE_EVENT_NAMES,
  OperatorOrderFileDtoSchema,
  OperatorOrderSseEventSchema,
  PublicOrderFileDtoSchema,
  PublicOrderTrackingDtoSchema,
  TARGET_V1_FILE_EXTENSIONS,
  UPLOAD_SESSION_STATUSES,
  UpdateOrderDownloadConsentSchema,
  getNextOrderStatusTransitions,
  isExtensionMatchingMimeType,
  isValidOrderStatusTransition,
  verifyFileMagicHeader,
} from '../index.js';

function makeFile(index: number, overrides: Record<string, unknown> = {}) {
  return {
    clientFileId: `f-${index}`,
    originalFilename: 'photo.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 1024,
    ...overrides,
  };
}

describe('Phase 06B order, upload, and tracking contracts', () => {
  it('enforces max 20 files, 50 MB individual limit, and 150 MB combined order size', () => {
    expect(FILE_UPLOAD_POLICY.maxFilesPerOrder).toBe(20);
    expect(FILE_UPLOAD_POLICY.maxFileSizeBytes).toBe(50 * 1024 * 1024);
    expect(FILE_UPLOAD_POLICY.maxTotalOrderBytes).toBe(150 * 1024 * 1024);

    const twentyDuplicateNames = Array.from({ length: 20 }, (_, i) => makeFile(i));
    const ok20 = InitUploadSessionSchema.parse({
      customerName: 'Kalyan',
      idempotencyKey: 'idem_key_0123456789',
      files: twentyDuplicateNames,
    });
    expect(ok20.files).toHaveLength(20);
    expect(ok20.expiryHours).toBe(DEFAULT_FILE_EXPIRY_HOURS);
    expect(ok20.downloadAuthorized).toBe(false);
    expect(
      UpdateOrderDownloadConsentSchema.parse({ downloadAuthorized: true }).downloadAuthorized,
    ).toBe(true);
    expect(() => UpdateOrderDownloadConsentSchema.parse({ downloadAuthorized: 'yes' })).toThrow();

    const tooMany21 = Array.from({ length: 21 }, (_, i) => makeFile(i));
    expect(() =>
      InitUploadSessionSchema.parse({
        customerName: 'Kalyan',
        idempotencyKey: 'idem_key_0123456789',
        files: tooMany21,
      }),
    ).toThrow();

    expect(() =>
      InitUploadSessionSchema.parse({
        customerName: 'Kalyan',
        idempotencyKey: 'idem_key_0123456789',
        files: [makeFile(1, { sizeBytes: 50 * 1024 * 1024 + 1 })],
      }),
    ).toThrow();

    const max150 = [
      makeFile(1, { sizeBytes: 50 * 1024 * 1024 }),
      makeFile(2, { sizeBytes: 50 * 1024 * 1024 }),
      makeFile(3, { sizeBytes: 50 * 1024 * 1024 }),
    ];
    expect(() =>
      InitUploadSessionSchema.parse({
        customerName: 'Kalyan',
        idempotencyKey: 'idem_key_0123456789',
        files: max150,
      }),
    ).not.toThrow();

    const over150 = Array.from({ length: 4 }, (_, i) =>
      makeFile(i, { sizeBytes: 40 * 1024 * 1024 }),
    );
    expect(() =>
      InitUploadSessionSchema.parse({
        customerName: 'Kalyan',
        idempotencyKey: 'idem_key_0123456789',
        files: over150,
      }),
    ).toThrow();
  });

  it('validates supported formats, expiry presets, and shop order numbering', () => {
    for (const ext of TARGET_V1_FILE_EXTENSIONS) {
      expect(extractSupportedFileExtension(`scan.${ext}`)).toBe(ext);
    }
    expect(extractSupportedFileExtension('payload.exe')).toBeNull();
    expect(extractSupportedFileExtension('../secret.pdf')).toBe('pdf');
    expect(() =>
      InitUploadSessionSchema.parse({
        customerName: 'Kalyan',
        idempotencyKey: 'idem_key_0123456789',
        files: [makeFile(1, { originalFilename: '../bad.pdf' })],
      }),
    ).toThrow();

    expect(FILE_EXPIRY_HOURS_OPTIONS).toEqual([1, 6, 24, 48, 72]);
    for (const hours of FILE_EXPIRY_HOURS_OPTIONS) {
      const parsed = InitUploadSessionSchema.parse({
        customerName: 'Kalyan',
        expiryHours: hours,
        idempotencyKey: 'idem_key_0123456789',
        files: [makeFile(1)],
      });
      expect(parsed.expiryHours).toBe(hours);
    }
    expect(() =>
      InitUploadSessionSchema.parse({
        customerName: 'Kalyan',
        expiryHours: 12,
        idempotencyKey: 'idem_key_0123456789',
        files: [makeFile(1)],
      }),
    ).toThrow();

    const completedAt = new Date('2026-12-12T10:00:00.000Z');
    expect(computeOrderExpiryFromCompletion(completedAt).toISOString()).toBe(
      '2026-12-13T10:00:00.000Z',
    );
    expect(formatShopOrderNumber(1)).toBe('PD-1001');
    expect(formatShopOrderNumber(15)).toBe('PD-1015');
    expect(ORDER_ROUTES.trackOrder).toBe('/api/v1/public/orders/:trackingToken');
    expect(
      CreateOrderSchema.safeParse({ uploadSessionId: 'u1', idempotencyKey: 'short' }).success,
    ).toBe(false);
  });

  it('strictly blocks internal storage or auth fields from public and operator file DTOs', () => {
    const cleanPublicFile = {
      id: 'f1',
      originalFilename: 'passport.jpg',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2048,
      scanStatus: 'CLEAN',
      failureReason: null,
    };
    expect(() =>
      PublicOrderFileDtoSchema.parse({ ...cleanPublicFile, storageKey: 's3/secret/key' }),
    ).toThrow();
    expect(() =>
      PublicOrderFileDtoSchema.parse({ ...cleanPublicFile, stagingKey: 's3/staging/key' }),
    ).toThrow();
    expect(() =>
      OperatorOrderFileDtoSchema.parse({
        ...cleanPublicFile,
        assetId: 'as_1',
        stage: 'originals',
        storageKey: 's3/secret/key',
      }),
    ).toThrow();
    expect(() =>
      PublicOrderTrackingDtoSchema.parse({
        shopName: 'Sri Lakshmi Xerox',
        shopSlug: 'sri-lakshmi',
        orderNumber: 'PD-1001',
        status: 'RECEIVED',
        downloadAuthorized: false,
        downloadConsentUpdatedAt: null,
        filesCount: 1,
        files: [cleanPublicFile],
        submittedAt: '2026-12-12T10:00:00.000Z',
        expiresAt: '2026-12-13T10:00:00.000Z',
        customerName: 'Should not leak',
      }),
    ).toThrow();

    expect(isExtensionMatchingMimeType('jpg', 'image/jpeg')).toBe(true);
    expect(isExtensionMatchingMimeType('pdf', 'image/jpeg')).toBe(false);
    expect(
      verifyFileMagicHeader(Uint8Array.from([0xff, 0xd8, 0xff, 0xff, 0xe0, 0x00]), 'jpg'),
    ).toEqual({
      valid: true,
    });
    expect(
      verifyFileMagicHeader(Uint8Array.from([0xff, 0xd8, 0xff, 0x00, 0xff, 0xd9]), 'jpg').valid,
    ).toBe(false);
    expect(UPLOAD_SESSION_STATUSES).toContain('COMMITTING');
    expect(
      InitUploadSessionSchema.safeParse({
        customerName: 'Kalyan',
        idempotencyKey: 'idem_key_0123456789',
        files: [makeFile(1, { originalFilename: 'doc.pdf', mimeType: 'image/jpeg' })],
      }).success,
    ).toBe(false);

    expect(isValidOrderStatusTransition('RECEIVED', 'IN_PROGRESS')).toBe(true);
    expect(isValidOrderStatusTransition('RECEIVED', 'READY_FOR_PICKUP')).toBe(true);
    expect(isValidOrderStatusTransition('RECEIVED', 'COLLECTED')).toBe(false);
    expect(isValidOrderStatusTransition('COLLECTED', 'RECEIVED')).toBe(false);
    expect(getNextOrderStatusTransitions('READY_FOR_PICKUP')).toEqual(['COLLECTED']);

    expect(ORDER_SSE_EVENT_NAMES).toContain('order.created');
    expect(
      OperatorOrderSseEventSchema.parse({
        type: 'connected',
        shopId: 'shop_1',
        timestamp: '2026-12-12T10:00:00.000Z',
      }).type,
    ).toBe('connected');
  });
});
