import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import {
  AppError,
  assertOrderStorageKey,
  buildOrderAssetKey,
  buildShopBrandingPrefix,
  buildStagingRootPrefix,
  buildTemporaryUploadKey,
  createS3StorageAdapter,
} from '../index.js';

const DEV_S3_ENV = {
  region: 'ap-south-1',
  bucketName: 'printdesk-private-test',
  prefix: 'printdesk/development',
  accessKeyId: undefined,
  secretAccessKey: undefined,
};
const ORDER_REF = { shopId: 'shop_1', orderId: 'ord_1' } as const;
const makeAdapter = (send: ReturnType<typeof vi.fn>, signUrl?: ReturnType<typeof vi.fn>) =>
  createS3StorageAdapter(DEV_S3_ENV, {
    client: { send } as unknown as S3Client,
    ...(signUrl
      ? {
          signUrl:
            signUrl as unknown as typeof import('@aws-sdk/s3-request-presigner').getSignedUrl,
        }
      : {}),
  });

describe('server-core private S3 upload, scan promotion, and streaming', () => {
  it('enforces environment prefix isolation and protects permanent branding paths', () => {
    const dev = 'printdesk/development';
    expect(buildShopBrandingPrefix(dev, 'shop_1')).toBe(`${dev}/shops/shop_1/branding`);
    expect(buildStagingRootPrefix(dev)).toBe(`${dev}/staging`);
    const stagingKey = buildTemporaryUploadKey(dev, 'shop_1', 'ord_1', 'up_1');
    const prodKey = buildOrderAssetKey(
      'printdesk/production',
      'shop_1',
      'ord_1',
      'originals',
      'as_1',
    );
    expect(stagingKey).toBe(`${dev}/staging/shops/shop_1/orders/ord_1/up_1`);
    expect(prodKey).toBe('printdesk/production/shops/shop_1/orders/ord_1/originals/as_1');

    const brandingKey = `${dev}/shops/shop_1/branding/logo.svg`;
    expect(stagingKey.startsWith(`${dev}/staging/`)).toBe(true);
    expect(brandingKey.startsWith(`${dev}/staging/`)).toBe(false);
    for (const [k, allow] of [
      [brandingKey, true],
      [prodKey, false],
      [stagingKey, false],
    ] as const) {
      expect(() => assertOrderStorageKey(dev, k, allow)).toThrowError(AppError);
    }
  });

  it('keeps upload authorization TTL independent before completion and honors existing order expiry', async () => {
    const signUrl = vi.fn(async () => 'https://example.invalid/signed-put');
    const adapter = makeAdapter(vi.fn(), signUrl);
    const now = new Date('2026-12-12T10:00:00.000Z');
    const basePdf = { ...ORDER_REF, contentType: 'application/pdf', contentLengthBytes: 1024, now };

    const freshGrant = await adapter.createPresignedUpload({
      ...basePdf,
      uploadId: 'up_fresh',
      contentLengthBytes: 2048,
      ttlSeconds: 600,
    });
    expect(freshGrant.expiresInSeconds).toBe(300);
    expect(freshGrant.uploadExpiresAt.toISOString()).toBe('2026-12-12T10:05:00.000Z');
    expect((signUrl.mock.calls[0]?.[1] as PutObjectCommand).input.IfNoneMatch).toBe('*');

    const boundedGrant = await adapter.createPresignedUpload({
      ...basePdf,
      uploadId: 'up_1',
      ttlSeconds: 300,
      orderExpiresAt: new Date('2026-12-12T10:00:45.000Z'),
    });
    expect(boundedGrant.expiresInSeconds).toBe(45);

    await expect(
      adapter.createPresignedUpload({ ...basePdf, uploadId: 'up_expired', orderExpiresAt: now }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
  });

  it('binds scan promotion to ETag/VersionId, rejects mismatches, and streams ranges cleanly', async () => {
    const sent: unknown[] = [];
    const adapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        sent.push(cmd);
        if (cmd instanceof HeadObjectCommand) {
          return { ETag: '"etag-clean-1"', VersionId: 'ver-1', ContentLength: 500 };
        }
        if (cmd instanceof GetObjectCommand) {
          return {
            Body: new ReadableStream(),
            ContentType: 'application/pdf',
            ContentLength: 500,
            ContentRange: 'bytes 0-499/1000',
            AcceptRanges: 'bytes',
          };
        }
        return {};
      }),
    );
    const now = new Date('2026-12-12T10:00:00.000Z');
    const expiresAt = new Date('2026-12-12T12:00:00.000Z');

    await expect(
      adapter.promoteVerifiedUpload({
        ...ORDER_REF,
        uploadId: 'up_1',
        assetId: 'as_1',
        expectedETag: 'etag-wrong',
        expectedVersionId: 'ver-1',
        scanStatus: 'CLEAN',
        expiresAt,
        now,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409 });

    await expect(
      adapter.promoteVerifiedUpload({
        ...ORDER_REF,
        uploadId: 'up_1',
        assetId: 'as_1',
        expectedETag: 'etag-clean-1',
        expectedVersionId: 'ver-other',
        scanStatus: 'CLEAN',
        expiresAt,
        now,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409 });

    const promoted = await adapter.promoteVerifiedUpload({
      ...ORDER_REF,
      uploadId: 'up_1',
      assetId: 'as_1',
      expectedETag: 'etag-clean-1',
      expectedVersionId: 'ver-1',
      scanStatus: 'CLEAN',
      expiresAt,
      now,
    });
    expect(promoted.key).toBe('printdesk/development/shops/shop_1/orders/ord_1/originals/as_1');
    const copyCmd = sent.find((c) => c instanceof CopyObjectCommand) as CopyObjectCommand;
    expect(copyCmd.input).toMatchObject({
      CopySourceIfMatch: 'etag-clean-1',
      IfNoneMatch: '*',
      TaggingDirective: 'REPLACE',
    });
    expect(copyCmd.input.CopySource).toContain('?versionId=ver-1');
    const delCmd = sent.find((c) => c instanceof DeleteObjectCommand) as DeleteObjectCommand;
    expect(delCmd.input).toMatchObject({
      Bucket: 'printdesk-private-test',
      Key: 'printdesk/development/staging/shops/shop_1/orders/ord_1/up_1',
      VersionId: 'ver-1',
    });

    const stream = await adapter.openAuthenticatedAssetStream({
      key: promoted.key,
      expiresAt,
      scanStatus: 'CLEAN',
      range: 'bytes=0-499',
      now,
    });
    expect(stream.statusCode).toBe(206);

    await expect(
      adapter.openAuthenticatedAssetStream({
        key: promoted.key,
        expiresAt: now,
        scanStatus: 'CLEAN',
        now,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
  });

  it('reads bounded staging header bytes and enforces staging key isolation', async () => {
    const adapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        if (cmd instanceof GetObjectCommand) {
          expect(cmd.input.Range).toBe('bytes=0-63');
          return {
            Body: {
              transformToByteArray: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
            },
          };
        }
        return {};
      }),
    );

    const header = await adapter.readStagingHeaderBytes({
      key: 'printdesk/development/staging/shops/shop_1/orders/ord_1/up_1',
    });
    expect(Array.from(header.slice(0, 4))).toEqual([0x25, 0x50, 0x44, 0x46]);

    await expect(
      adapter.readStagingHeaderBytes({
        key: 'printdesk/development/shops/shop_1/orders/ord_1/originals/as_1',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', statusCode: 400 });
  });

  it('supports staged batch keys during promotion and blocks cross-shop staging key injection', async () => {
    const adapter = makeAdapter(
      vi.fn(async (cmd: unknown) =>
        cmd instanceof HeadObjectCommand
          ? { ETag: '"etag-stg"', VersionId: 'ver-stg', ContentLength: 1024 }
          : {},
      ),
    );
    const now = new Date('2026-12-12T10:00:00.000Z');
    const expiresAt = new Date('2026-12-13T10:00:00.000Z');
    const base = {
      ...ORDER_REF,
      uploadId: 'up_batch',
      assetId: 'as_batch',
      expectedETag: 'etag-stg',
      scanStatus: 'CLEAN' as const,
      expiresAt,
      now,
    };
    const promoted = await adapter.promoteVerifiedUpload({
      ...base,
      stagingKey: 'printdesk/development/staging/shops/shop_1/orders/stg_batch1/up_batch',
      expectedVersionId: 'ver-stg',
    });
    expect(promoted.key).toBe('printdesk/development/shops/shop_1/orders/ord_1/originals/as_batch');
    expect(promoted.stagingDeleted).toBe(true);
    await expect(
      adapter.promoteVerifiedUpload({
        ...base,
        stagingKey: 'printdesk/development/staging/shops/shop_other/orders/stg_batch1/up_batch',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', statusCode: 400 });
  });
});
