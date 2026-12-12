import { describe, expect, it } from 'vitest';
import { hashOpaqueToken } from '../crypto.js';
import {
  CleanupJobModel,
  OrderEventModel,
  OrderFileModel,
  OrderModel,
  SavedLayoutModel,
  ShopCounterModel,
  UploadSessionModel,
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
});
