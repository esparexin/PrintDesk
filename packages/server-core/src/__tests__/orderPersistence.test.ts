import { Types } from 'mongoose';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  LayoutPlacementSchema,
  SheetCanvasSpecSchema,
} from '@printdesk/contracts';
import { describe, expect, it, vi } from 'vitest';
import { hashOpaqueToken } from '../crypto.js';
import {
  CleanupJobModel,
  OrderEventModel,
  OrderFileModel,
  OrderModel,
  SavedLayoutModel,
  ShopCounterModel,
  UploadSessionModel,
  createMongoOrderPersistence,
  createMongoSavedLayoutRepository,
  normalizeOptionalFields,
  nullToUndefined,
} from '../index.js';

function indexSummary(model: {
  schema: { indexes: () => Array<[Record<string, unknown>, Record<string, unknown>]> };
}) {
  return model.schema.indexes().map(([fields, opts]) => ({
    fields,
    unique: Boolean(opts['unique']),
    ttl: opts['expireAfterSeconds'],
  }));
}

describe('Phase 06B shared Mongoose models, indexes, and token privacy', () => {
  it('defines all justified indexes and avoids destructive MongoDB TTL on orders', () => {
    const uploadIdx = indexSummary(UploadSessionModel);
    expect(uploadIdx).toContainEqual({
      fields: { shopId: 1, idempotencyKey: 1 },
      unique: true,
      ttl: undefined,
    });
    expect(uploadIdx).toContainEqual({
      fields: { shopId: 1, status: 1, expiresAt: 1 },
      unique: false,
      ttl: undefined,
    });
    expect(uploadIdx).toContainEqual({
      fields: { status: 1, expiresAt: 1 },
      unique: false,
      ttl: undefined,
    });

    expect(indexSummary(ShopCounterModel)).toContainEqual({
      fields: { shopId: 1 },
      unique: true,
      ttl: undefined,
    });

    const orderIdx = indexSummary(OrderModel);
    expect(orderIdx).toContainEqual({
      fields: { shopId: 1, orderNumber: 1 },
      unique: true,
      ttl: undefined,
    });
    expect(orderIdx).toContainEqual({
      fields: { trackingTokenHash: 1 },
      unique: true,
      ttl: undefined,
    });
    expect(orderIdx).toContainEqual({
      fields: { storageCleanupStatus: 1, expiresAt: 1 },
      unique: false,
      ttl: undefined,
    });
    expect(orderIdx).toContainEqual({
      fields: { uploadSessionId: 1 },
      unique: true,
      ttl: undefined,
    });
    expect(orderIdx.every((idx) => idx.ttl === undefined)).toBe(true);

    const fileIdx = indexSummary(OrderFileModel);
    expect(fileIdx).toContainEqual({
      fields: { assetId: 1 },
      unique: true,
      ttl: undefined,
    });
    expect(fileIdx).toContainEqual({
      fields: { shopId: 1, orderId: 1, createdAt: 1 },
      unique: false,
      ttl: undefined,
    });
    expect(fileIdx).toContainEqual({
      fields: { scanStatus: 1, createdAt: 1 },
      unique: false,
      ttl: undefined,
    });
    expect(fileIdx.some((idx) => 'originalFilename' in idx.fields && idx.unique)).toBe(false);

    expect(indexSummary(OrderEventModel)).toContainEqual({
      fields: { orderId: 1, createdAt: 1 },
      unique: false,
      ttl: undefined,
    });

    const cleanupIdx = indexSummary(CleanupJobModel);
    expect(cleanupIdx).toContainEqual({
      fields: { orderId: 1 },
      unique: true,
      ttl: undefined,
    });
    expect(cleanupIdx).toContainEqual({
      fields: { status: 1, nextRetryAt: 1 },
      unique: false,
      ttl: undefined,
    });

    const layoutIdx = indexSummary(SavedLayoutModel);
    expect(layoutIdx).toContainEqual({
      fields: { shopId: 1, orderId: 1, updatedAt: -1 },
      unique: false,
      ttl: undefined,
    });
    expect(layoutIdx).toContainEqual({
      fields: { shopId: 1, orderId: 1, name: 1 },
      unique: true,
      ttl: undefined,
    });
  });

  it('derives deterministic SHA-256 hashes for private tracking tokens without storing raw tokens', () => {
    const rawToken = 'pd_trk_secret_unguessable_token_value_123456';
    const hashA = hashOpaqueToken(rawToken);
    const hashB = hashOpaqueToken(rawToken);
    expect(hashA).toBe(hashB);
    expect(hashA).not.toContain(rawToken);
    expect(hashA).toHaveLength(64);
  });

  it('normalizes legacy null values on optional repository fields to undefined', async () => {
    expect(nullToUndefined(null)).toBeUndefined();
    expect(nullToUndefined('solid')).toBe('solid');
    const normalized = normalizeOptionalFields(
      { id: 'pl_1', background: null as unknown as undefined },
      ['background'],
    );
    expect('background' in normalized).toBe(false);
    expect(normalized.background).toBeUndefined();

    const oid = () => new Types.ObjectId();
    const [shopId, orderId, layoutId, userId] = [oid(), oid(), oid(), oid()];
    const now = new Date('2026-12-13T00:00:00.000Z');
    const findOneSpy = vi.spyOn(SavedLayoutModel, 'findOne').mockReturnValue({
      lean: async () => ({
        _id: layoutId,
        shopId,
        orderId,
        name: 'Legacy Null Layout',
        printStatus: 'PENDING_PRINT',
        canvas: SheetCanvasSpecSchema.parse({}),
        items: [
          {
            id: 'pl_legacy_1',
            fileId: 'file_legacy_1',
            assetId: 'as_legacy_1',
            pageIndex: 0,
            xMm: 10,
            yMm: 10,
            widthMm: 35,
            heightMm: 45,
            zIndex: 0,
            transform: DEFAULT_IMAGE_TRANSFORM,
            adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
            background: null,
            imageFit: null,
            resizeAspectLocked: null,
          },
        ],
        createdByUserId: userId,
        updatedByUserId: userId,
        lastPrintedAt: null,
        createdAt: now,
        updatedAt: now,
      }),
    } as never);

    try {
      const repo = createMongoSavedLayoutRepository();
      const loaded = await repo.findByIdScoped(
        shopId.toString(),
        orderId.toString(),
        layoutId.toString(),
      );
      expect(loaded).not.toBeNull();
      const firstItem = loaded!.items[0]!;
      expect(
        'background' in firstItem || 'imageFit' in firstItem || 'resizeAspectLocked' in firstItem,
      ).toBe(false);
      expect(() => LayoutPlacementSchema.parse(firstItem)).not.toThrow();
    } finally {
      findOneSpy.mockRestore();
    }
  });

  it('maps live Mongoose UploadSession subdocuments cleanly without Mongoose internals', async () => {
    const shopId = new Types.ObjectId();
    const expected = [
      {
        clientFileId: 'c1',
        uploadId: 'up_1',
        assetId: 'as_1',
        originalFilename: 'doc.pdf',
        extension: 'pdf' as const,
        mimeType: 'application/pdf' as const,
        declaredSizeBytes: 1024,
        stagingKey: 'printdesk/development/staging/shops/s1/orders/stg_1/up_1',
      },
    ];
    const doc = new UploadSessionModel({
      shopId,
      idempotencyKey: 'idem_mongoose_map_01',
      requestFingerprint: 'fp_1',
      customerName: 'Ananya',
      printInstructions: '',
      expiryHours: 24,
      status: 'INITIATED',
      expectedFiles: expected,
      expiresAt: new Date('2026-12-14T00:00:00.000Z'),
    });
    const createSpy = vi.spyOn(UploadSessionModel, 'create').mockResolvedValue(doc as never);
    try {
      const { session } = await createMongoOrderPersistence().uploads.createOrReuseUploadSession({
        shopId: shopId.toString(),
        idempotencyKey: 'idem_mongoose_map_01',
        requestFingerprint: 'fp_1',
        customerName: 'Ananya',
        printInstructions: '',
        expiryHours: 24,
        expectedFiles: expected,
        expiresAt: doc.expiresAt,
      });
      expect(session.expectedFiles).toEqual(expected);
      expect(session.downloadAuthorized).toBe(false);
      expect('$__' in session.expectedFiles[0]!).toBe(false);
    } finally {
      createSpy.mockRestore();
    }
  });
});
