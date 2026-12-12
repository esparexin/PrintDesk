import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectVersionsCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import {
  AppError,
  assertOrderDeletionPrefix,
  assertOrderStorageKey,
  buildOrderAssetKey,
  buildOrderRootPrefix,
  buildShopBrandingPrefix,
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

describe('server-core private S3 storage adapter and isolation guards', () => {
  it('enforces environment prefix isolation and protects permanent branding paths', () => {
    expect(buildShopBrandingPrefix('printdesk/development', 'shop_1')).toBe(
      'printdesk/development/shops/shop_1/branding',
    );
    expect(buildTemporaryUploadKey('printdesk/development', 'shop_1', 'ord_1', 'up_1')).toBe(
      'printdesk/development/shops/shop_1/orders/ord_1/staging/up_1',
    );
    expect(buildOrderAssetKey('printdesk/production', 'shop_1', 'ord_1', 'originals', 'as_1')).toBe(
      'printdesk/production/shops/shop_1/orders/ord_1/originals/as_1',
    );

    const brandingKey = 'printdesk/development/shops/shop_1/branding/logo.svg';
    const prodKey = 'printdesk/production/shops/shop_1/orders/ord_1/originals/as_1';
    const stagingKey = 'printdesk/development/shops/shop_1/orders/ord_1/staging/up_1';
    expect(() => assertOrderStorageKey('printdesk/development', brandingKey, true)).toThrowError(
      AppError,
    );
    expect(() => assertOrderStorageKey('printdesk/development', prodKey, false)).toThrowError(
      AppError,
    );
    expect(() => assertOrderStorageKey('printdesk/development', stagingKey, false)).toThrowError(
      AppError,
    );
    expect(() =>
      assertOrderDeletionPrefix('printdesk/development', 'printdesk/development/shops/shop_1/'),
    ).toThrowError(AppError);
  });

  it('issues non-overwriting presigned staging uploads bounded by immutable order expiry', async () => {
    const signUrl = vi.fn(async () => 'https://example.invalid/signed-put');
    const adapter = makeAdapter(vi.fn(), signUrl);

    const now = new Date('2026-12-12T10:00:00.000Z');
    const expiresAt = new Date('2026-12-12T10:00:45.000Z');
    const grant = await adapter.createPresignedUpload({
      ...ORDER_REF,
      uploadId: 'up_1',
      contentType: 'application/pdf',
      contentLengthBytes: 1024,
      ttlSeconds: 300,
      expiresAt,
      now,
    });

    expect(grant.key).toBe('printdesk/development/shops/shop_1/orders/ord_1/staging/up_1');
    expect(grant.expiresInSeconds).toBe(45);
    expect(grant.requiredHeaders['if-none-match']).toBe('*');
    const signedCmd = signUrl.mock.calls[0]?.[1] as PutObjectCommand;
    expect(signedCmd.input.IfNoneMatch).toBe('*');

    await expect(
      adapter.createPresignedUpload({
        ...ORDER_REF,
        uploadId: 'up_2',
        contentType: 'application/pdf',
        contentLengthBytes: 1024,
        expiresAt: now,
        now,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
  });

  it('gates promotion on CLEAN scan, prevents original overwrite, and streams ranges', async () => {
    const sentCommands: unknown[] = [];
    const adapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        sentCommands.push(cmd);
        if (cmd instanceof ListObjectVersionsCommand) return { Versions: [], DeleteMarkers: [] };
        if (cmd instanceof CopyObjectCommand || cmd instanceof DeleteObjectCommand) return {};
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
        scanStatus: 'PENDING_SCAN',
        expiresAt,
        now,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });

    const promoted = await adapter.promoteVerifiedUpload({
      ...ORDER_REF,
      uploadId: 'up_1',
      assetId: 'as_1',
      scanStatus: 'CLEAN',
      expiresAt,
      now,
    });
    expect(promoted.key).toBe('printdesk/development/shops/shop_1/orders/ord_1/originals/as_1');
    expect((sentCommands[0] as CopyObjectCommand).input.IfNoneMatch).toBe('*');

    const stream = await adapter.openAuthenticatedAssetStream({
      key: promoted.key,
      expiresAt,
      scanStatus: 'CLEAN',
      range: 'bytes=0-499',
      now,
    });
    expect(stream.statusCode).toBe(206);
    expect(stream.contentRange).toBe('bytes 0-499/1000');

    await expect(
      adapter.openAuthenticatedAssetStream({
        key: promoted.key,
        expiresAt: now,
        scanStatus: 'CLEAN',
        now,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });

    const conflictAdapter = makeAdapter(
      vi.fn(async () => {
        throw Object.assign(new Error('PreconditionFailed'), {
          name: 'PreconditionFailed',
          $metadata: { httpStatusCode: 412 },
        });
      }),
    );
    await expect(
      conflictAdapter.promoteVerifiedUpload({
        ...ORDER_REF,
        uploadId: 'up_1',
        assetId: 'as_1',
        scanStatus: 'CLEAN',
        expiresAt,
        now,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409 });
  });

  it('performs paginated version-aware deletion and surfaces partial cleanup errors', async () => {
    const orderPrefix = `${buildOrderRootPrefix('printdesk/development', 'shop_1', 'ord_1')}/`;
    const assetKey = buildOrderAssetKey(
      'printdesk/development',
      'shop_1',
      'ord_1',
      'originals',
      'as_1',
    );
    let pageCalls = 0;

    const adapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        if (cmd instanceof ListObjectVersionsCommand) {
          pageCalls += 1;
          return pageCalls === 1
            ? {
                IsTruncated: true,
                NextKeyMarker: assetKey,
                NextVersionIdMarker: 'v1',
                Versions: [{ Key: assetKey, VersionId: 'v1' }],
                DeleteMarkers: [{ Key: assetKey, VersionId: 'dm1' }],
              }
            : { IsTruncated: false, Versions: [{ Key: assetKey, VersionId: 'v2' }] };
        }
        return cmd instanceof DeleteObjectsCommand ? { Errors: [] } : {};
      }),
    );
    expect((await adapter.deleteOrderAssetsByPrefix({ orderPrefix })).deletedCount).toBe(3);

    const failingAdapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        if (cmd instanceof ListObjectVersionsCommand) {
          return { IsTruncated: false, Versions: [{ Key: assetKey, VersionId: 'v1' }] };
        }
        return cmd instanceof DeleteObjectsCommand ? { Errors: [{ Key: assetKey }] } : {};
      }),
    );
    await expect(failingAdapter.deleteOrderAsset({ key: assetKey })).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      statusCode: 503,
    });
    await expect(
      adapter.deleteOrderAsset({ key: 'printdesk/development/shops/shop_1/branding/logo.svg' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
  });
});
