import {
  CopyObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import type { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { FILE_UPLOAD_POLICY, SHOP_LOGO_POLICY } from '@printdesk/contracts';
import type { S3Env } from './env.js';
import {
  createConflictError,
  createNotFoundError,
  createServiceUnavailableError,
  createValidationError,
} from './errors.js';
import {
  deleteShopBrandingAssetVersionAware,
  deleteShopBrandingPrefixVersionAware,
} from './s3Deletion.js';
import { headS3Object } from './s3Inspection.js';
import {
  assertShopBrandingKey,
  assertSafeS3Prefix,
  buildShopBrandingAssetKey,
  buildShopBrandingUploadKey,
  mapS3ProviderFailure,
  matchesProviderError,
  normalizeETag,
} from './s3Keys.js';
import type { HeadOrderAssetResult, PresignedUploadGrant, S3AssetStreamResult } from './s3Types.js';

/** Creates isolated S3 operations for shop branding logos under shops/{shopId}/branding. */
export function createS3BrandingAdapter(
  env: S3Env,
  client: S3Client,
  signUrl: typeof getSignedUrl,
) {
  const rootPrefix = assertSafeS3Prefix(env.prefix);

  return {
    async createBrandingPresignedUpload(input: {
      shopId: string;
      stagingId: string;
      contentType: string;
      contentLengthBytes: number;
      ttlSeconds?: number;
      now?: Date;
    }): Promise<PresignedUploadGrant> {
      const now = input.now ?? new Date();
      if (
        !Number.isInteger(input.contentLengthBytes) ||
        input.contentLengthBytes < SHOP_LOGO_POLICY.minBytes ||
        input.contentLengthBytes > SHOP_LOGO_POLICY.maxFileSizeBytes
      ) {
        throw createValidationError('Shop logo size exceeds allowed 2 MB limit');
      }
      const ttl = Math.max(
        1,
        Math.min(
          input.ttlSeconds ?? FILE_UPLOAD_POLICY.defaultPresignedUploadTtlSeconds,
          FILE_UPLOAD_POLICY.maxPresignedUploadTtlSeconds,
        ),
      );
      const key = buildShopBrandingUploadKey(rootPrefix, input.shopId, input.stagingId);
      const cmd = new PutObjectCommand({
        Bucket: env.bucketName,
        Key: key,
        ContentType: input.contentType.trim(),
        ContentLength: input.contentLengthBytes,
        IfNoneMatch: '*',
      });
      try {
        const uploadUrl = await signUrl(client, cmd, { expiresIn: ttl });
        return {
          uploadUrl,
          key,
          expiresInSeconds: ttl,
          uploadExpiresAt: new Date(now.getTime() + ttl * 1000),
          requiredHeaders: { 'content-type': input.contentType.trim(), 'if-none-match': '*' },
        };
      } catch (error) {
        throw mapS3ProviderFailure('S3 branding upload initialization failed', error);
      }
    },

    async headBrandingAsset(shopId: string, key: string): Promise<HeadOrderAssetResult> {
      assertShopBrandingKey(rootPrefix, shopId, key, true);
      return headS3Object(client, env.bucketName, key, 'S3 branding head failed');
    },

    async readBrandingStagingRange(
      shopId: string,
      key: string,
      start: number,
      end: number,
    ): Promise<Uint8Array> {
      assertShopBrandingKey(rootPrefix, shopId, key, true);
      try {
        const res = await client.send(
          new GetObjectCommand({
            Bucket: env.bucketName,
            Key: key,
            Range: `bytes=${Math.max(0, start)}-${Math.max(0, end)}`,
          }),
        );
        return res.Body ? await res.Body.transformToByteArray() : new Uint8Array(0);
      } catch (error) {
        if (matchesProviderError(error, 404, 'NotFound', 'NoSuchKey')) {
          throw createNotFoundError('Uploaded shop logo was not found in staging');
        }
        throw mapS3ProviderFailure('S3 branding inspection failed', error);
      }
    },

    async promoteBrandingLogo(input: {
      shopId: string;
      stagingId: string;
      assetId: string;
      expectedETag: string;
      contentType: string;
    }): Promise<{ key: string }> {
      const stagingKey = buildShopBrandingUploadKey(rootPrefix, input.shopId, input.stagingId);
      const targetKey = buildShopBrandingAssetKey(rootPrefix, input.shopId, input.assetId);
      const expectedETag = normalizeETag(input.expectedETag);
      try {
        await client.send(
          new CopyObjectCommand({
            Bucket: env.bucketName,
            CopySource: `${env.bucketName}/${stagingKey}`,
            CopySourceIfMatch: expectedETag,
            Key: targetKey,
            ContentType: input.contentType,
            MetadataDirective: 'REPLACE',
            IfNoneMatch: '*',
            TaggingDirective: 'REPLACE',
          }),
        );
        await deleteShopBrandingAssetVersionAware(
          client,
          env.bucketName,
          rootPrefix,
          input.shopId,
          stagingKey,
        ).catch(() => undefined);
        return { key: targetKey };
      } catch (error) {
        if (matchesProviderError(error, 412, 'PreconditionFailed')) {
          throw createConflictError('Staged shop logo changed before promotion');
        }
        if (matchesProviderError(error, 404, 'NoSuchKey', 'NotFound')) {
          throw createNotFoundError('Uploaded shop logo not found');
        }
        throw mapS3ProviderFailure('S3 branding promotion failed', error);
      }
    },

    async openBrandingLogoStream(shopId: string, key: string): Promise<S3AssetStreamResult> {
      assertShopBrandingKey(rootPrefix, shopId, key, false);
      try {
        const res = await client.send(new GetObjectCommand({ Bucket: env.bucketName, Key: key }));
        if (!res.Body) throw createServiceUnavailableError('S3 returned an empty branding body');
        return {
          body: res.Body,
          statusCode: 200,
          contentType: res.ContentType ?? 'application/octet-stream',
          contentLength: res.ContentLength ?? null,
          contentRange: null,
          acceptRanges: null,
        };
      } catch (error) {
        if (matchesProviderError(error, 404, 'NoSuchKey', 'NotFound')) {
          throw createNotFoundError('Shop logo not found');
        }
        throw mapS3ProviderFailure('S3 branding stream failed', error);
      }
    },

    deleteBrandingAsset: (shopId: string, key: string) =>
      deleteShopBrandingAssetVersionAware(client, env.bucketName, rootPrefix, shopId, key),
    deleteBrandingPrefix: (shopId: string) =>
      deleteShopBrandingPrefixVersionAware(client, env.bucketName, rootPrefix, shopId),
  };
}
