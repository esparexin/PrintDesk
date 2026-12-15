import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import { createS3StorageAdapter } from '../index.js';

const DEV_S3_ENV = {
  region: 'ap-south-1',
  bucketName: 'printdesk-private-test',
  prefix: 'printdesk/development',
  accessKeyId: undefined,
  secretAccessKey: undefined,
};

describe('server-core VALIDATED promotion, streaming, and bounded range reads', () => {
  it('promotes and streams VALIDATED assets, blocks PENDING_SCAN, and reads staging ranges', async () => {
    const adapter = createS3StorageAdapter(DEV_S3_ENV, {
      client: {
        send: vi.fn(async (cmd: unknown) => {
          if (cmd instanceof HeadObjectCommand) {
            return { ETag: '"etag-val-1"', VersionId: 'ver-1', ContentLength: 120 };
          }
          if (cmd instanceof GetObjectCommand) {
            return {
              ETag: '"etag-val-1"',
              VersionId: 'ver-1',
              Body: {
                transformToByteArray: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
              },
              ContentType: 'application/pdf',
              ContentLength: 5,
              AcceptRanges: 'bytes',
            };
          }
          return {};
        }),
      } as unknown as S3Client,
    });

    const now = new Date('2026-12-12T10:00:00.000Z');
    const expiresAt = new Date('2026-12-12T12:00:00.000Z');
    const rangeBytes = await adapter.readStagingByteRange({
      key: 'printdesk/development/staging/shops/shop_1/orders/ord_1/up_val',
      start: 0,
      end: 63,
    });
    expect(Array.from(rangeBytes.slice(0, 4))).toEqual([0x25, 0x50, 0x44, 0x46]);

    const promoted = await adapter.promoteVerifiedUpload({
      shopId: 'shop_1',
      orderId: 'ord_1',
      uploadId: 'up_val',
      assetId: 'as_val',
      expectedETag: 'etag-val-1',
      expectedVersionId: 'ver-1',
      scanStatus: 'VALIDATED',
      expiresAt,
      now,
    });
    expect(promoted.key).toBe('printdesk/development/shops/shop_1/orders/ord_1/originals/as_val');

    const stream = await adapter.openAuthenticatedAssetStream({
      key: promoted.key,
      expiresAt,
      scanStatus: 'VALIDATED',
      now,
    });
    expect(stream.statusCode).toBe(200);

    await expect(
      adapter.openAuthenticatedAssetStream({
        key: promoted.key,
        expiresAt,
        scanStatus: 'PENDING_SCAN',
        now,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });

    await expect(
      adapter.readStagingByteRange({
        key: 'printdesk/development/staging/shops/shop_1/orders/ord_1/up_val',
        start: 0,
        end: 63,
        expectedETag: 'etag-other',
        expectedVersionId: 'ver-1',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409 });

    const mismatchClient = createS3StorageAdapter(DEV_S3_ENV, {
      client: {
        send: vi.fn(async (cmd: unknown) => {
          if (cmd instanceof GetObjectCommand) {
            return {
              ETag: '"etag-val-1"',
              VersionId: 'ver-replaced',
              Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
            };
          }
          return {};
        }),
      } as unknown as S3Client,
    });
    await expect(
      mismatchClient.readStagingByteRange({
        key: 'printdesk/development/staging/shops/shop_1/orders/ord_1/up_val',
        start: 0,
        end: 63,
        expectedETag: 'etag-val-1',
        expectedVersionId: 'ver-1',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409 });

    const emptyBodyClient = createS3StorageAdapter(DEV_S3_ENV, {
      client: {
        send: vi.fn(async () => ({ ETag: '"etag-val-1"', VersionId: 'ver-1' })),
      } as unknown as S3Client,
    });
    await expect(
      emptyBodyClient.readStagingByteRange({
        key: 'printdesk/development/staging/shops/shop_1/orders/ord_1/up_val',
        start: 0,
        end: 63,
      }),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE', statusCode: 503 });
  });
});
