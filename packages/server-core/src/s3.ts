import {
  CopyObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { FILE_UPLOAD_POLICY } from '@printdesk/contracts';
import type { S3Env } from './env.js';
import {
  createConflictError,
  createNotFoundError,
  createServiceUnavailableError,
  createValidationError,
} from './errors.js';
import { createS3BrandingAdapter } from './s3Branding.js';
import { deleteOrderAssetVersionAware, deleteOrderPrefixVersionAware } from './s3Deletion.js';
import {
  createS3Client,
  inspectOrderAssetHead,
  readStagingByteHeader,
  readStagingByteRange,
} from './s3Inspection.js';
import {
  assertAssetAccessAllowed,
  assertAssetReadyForAccess,
  assertOrderStorageKey,
  assertSafeS3Prefix,
  buildOrderAssetKey,
  buildTemporaryUploadKey,
  extractTemporaryUploadOrderId,
  mapS3ProviderFailure,
  matchesProviderError,
  normalizeETag,
} from './s3Keys.js';
import type {
  AuthenticatedS3StreamInput,
  PresignedUploadGrant,
  PresignedUploadInput,
  PromoteUploadInput,
  ReadStagingRangeInput,
  S3AdapterOptions,
  S3AssetStreamResult,
} from './s3Types.js';

const BYTE_RANGE_PATTERN = /^bytes=\d+-\d*$|^bytes=-\d+$/;

export function createS3StorageAdapter(env: S3Env, options: S3AdapterOptions = {}) {
  const rootPrefix = assertSafeS3Prefix(env.prefix);
  const client = createS3Client(env, options.client);
  const signUrl = options.signUrl ?? getSignedUrl;

  async function createPresignedUpload(input: PresignedUploadInput): Promise<PresignedUploadGrant> {
    const now = input.now ?? new Date();
    if (input.orderExpiresAt) {
      assertAssetAccessAllowed(input.orderExpiresAt, now);
    }

    const maxBytes = input.maxSizeBytes ?? FILE_UPLOAD_POLICY.maxFileSizeBytes;
    if (
      !Number.isInteger(input.contentLengthBytes) ||
      input.contentLengthBytes < FILE_UPLOAD_POLICY.minBytes ||
      input.contentLengthBytes > maxBytes
    ) {
      throw createValidationError('File size exceeds allowed upload policy');
    }
    const contentType = input.contentType.trim();
    if (!contentType) {
      throw createValidationError('Content type must not be empty');
    }

    const requestedTtl = input.ttlSeconds ?? FILE_UPLOAD_POLICY.defaultPresignedUploadTtlSeconds;
    const orderCapSec = input.orderExpiresAt
      ? Math.max(1, Math.floor((input.orderExpiresAt.getTime() - now.getTime()) / 1000))
      : FILE_UPLOAD_POLICY.maxPresignedUploadTtlSeconds;
    const boundedTtl = Math.max(
      1,
      Math.min(requestedTtl, FILE_UPLOAD_POLICY.maxPresignedUploadTtlSeconds, orderCapSec),
    );
    const uploadExpiresAt = new Date(now.getTime() + boundedTtl * 1000);
    const key = buildTemporaryUploadKey(rootPrefix, input.shopId, input.orderId, input.uploadId);
    const command = new PutObjectCommand({
      Bucket: env.bucketName,
      Key: key,
      ContentType: contentType,
      ContentLength: input.contentLengthBytes,
      IfNoneMatch: '*',
    });

    try {
      const uploadUrl = await signUrl(client, command, { expiresIn: boundedTtl });
      return {
        uploadUrl,
        key,
        expiresInSeconds: boundedTtl,
        uploadExpiresAt,
        requiredHeaders: { 'content-type': contentType, 'if-none-match': '*' },
      };
    } catch (error) {
      throw mapS3ProviderFailure('S3 presigned upload initialization failed', error);
    }
  }

  async function promoteVerifiedUpload(
    input: PromoteUploadInput,
  ): Promise<{ key: string; stagingDeleted: boolean }> {
    assertAssetAccessAllowed(input.expiresAt, input.now ?? new Date());
    assertAssetReadyForAccess(input.scanStatus);

    const expectedETag = normalizeETag(input.expectedETag);
    if (!expectedETag) {
      throw createValidationError('Scanned object ETag is required for promotion');
    }
    const stagingOrderSegment = input.stagingKey
      ? extractTemporaryUploadOrderId(rootPrefix, input.shopId, input.stagingKey, input.uploadId)
      : input.orderId;
    if (!stagingOrderSegment) {
      throw createValidationError('Staged asset key does not match expected shop upload path');
    }
    const stagingKey = buildTemporaryUploadKey(
      rootPrefix,
      input.shopId,
      stagingOrderSegment,
      input.uploadId,
    );
    const targetKey = buildOrderAssetKey(
      rootPrefix,
      input.shopId,
      input.orderId,
      input.stage ?? 'originals',
      input.assetId,
    );

    try {
      const head = await client.send(
        new HeadObjectCommand({
          Bucket: env.bucketName,
          Key: stagingKey,
          ...(input.expectedVersionId ? { VersionId: input.expectedVersionId } : {}),
        }),
      );
      if (normalizeETag(head.ETag) !== expectedETag) {
        throw createConflictError('Scanned staging object ETag changed before promotion');
      }
      if (input.expectedVersionId && head.VersionId !== input.expectedVersionId) {
        throw createConflictError('Scanned staging object VersionId changed before promotion');
      }

      const encodedSource = input.expectedVersionId
        ? `${env.bucketName}/${stagingKey}?versionId=${encodeURIComponent(input.expectedVersionId)}`
        : `${env.bucketName}/${stagingKey}`;
      await client.send(
        new CopyObjectCommand({
          Bucket: env.bucketName,
          CopySource: encodedSource,
          CopySourceIfMatch: expectedETag,
          Key: targetKey,
          IfNoneMatch: '*',
          TaggingDirective: 'REPLACE',
        }),
      );
      let stagingDeleted = false;
      try {
        const deleted = await deleteOrderAssetVersionAware(
          client,
          env.bucketName,
          rootPrefix,
          stagingKey,
        );
        stagingDeleted = deleted.verifiedEmpty;
      } catch {
        stagingDeleted = false;
      }
      return { key: targetKey, stagingDeleted };
    } catch (error) {
      if (matchesProviderError(error, 412, 'PreconditionFailed')) {
        throw createConflictError('Scanned source changed or accepted asset already exists');
      }
      if (matchesProviderError(error, 404, 'NoSuchKey', 'NotFound')) {
        throw createNotFoundError('Uploaded staging object not found');
      }
      throw mapS3ProviderFailure('S3 verified upload promotion failed', error);
    }
  }

  async function openAuthenticatedAssetStream(
    input: AuthenticatedS3StreamInput,
  ): Promise<S3AssetStreamResult> {
    assertAssetAccessAllowed(input.expiresAt, input.now ?? new Date());
    assertOrderStorageKey(rootPrefix, input.key, false);
    assertAssetReadyForAccess(input.scanStatus);

    if (input.range !== undefined && !BYTE_RANGE_PATTERN.test(input.range)) {
      throw createValidationError('Invalid byte range requested');
    }

    try {
      const response = await client.send(
        new GetObjectCommand({
          Bucket: env.bucketName,
          Key: input.key,
          ...(input.range ? { Range: input.range } : {}),
        }),
      );
      if (!response.Body) {
        throw createServiceUnavailableError('S3 returned an empty response body');
      }
      return {
        body: response.Body,
        statusCode: input.range && response.ContentRange ? 206 : 200,
        contentType: response.ContentType ?? 'application/octet-stream',
        contentLength: response.ContentLength ?? null,
        contentRange: response.ContentRange ?? null,
        acceptRanges: response.AcceptRanges ?? 'bytes',
      };
    } catch (error) {
      if (matchesProviderError(error, 404, 'NoSuchKey', 'NotFound')) {
        throw createNotFoundError('Requested asset not found');
      }
      if (matchesProviderError(error, 416, 'InvalidRange')) {
        throw createValidationError('Requested range is not satisfiable');
      }
      throw mapS3ProviderFailure('S3 authenticated streaming failed', error);
    }
  }

  return {
    rootPrefix,
    createPresignedUpload,
    promoteVerifiedUpload,
    openAuthenticatedAssetStream,
    headOrderAsset: (input: { key: string }) =>
      inspectOrderAssetHead(client, env.bucketName, rootPrefix, input.key),
    readStagingHeaderBytes: (input: { key: string; maxBytes?: number }) =>
      readStagingByteHeader(client, env.bucketName, rootPrefix, input.key, input.maxBytes),
    readStagingByteRange: (input: ReadStagingRangeInput) =>
      readStagingByteRange(client, env.bucketName, rootPrefix, input.key, input.start, input.end, {
        expectedETag: input.expectedETag,
        expectedVersionId: input.expectedVersionId,
      }),
    deleteOrderAsset: (input: { key: string }) =>
      deleteOrderAssetVersionAware(client, env.bucketName, rootPrefix, input.key),
    deleteOrderAssetsByPrefix: (input: { orderPrefix: string }) =>
      deleteOrderPrefixVersionAware(client, env.bucketName, rootPrefix, input.orderPrefix),
    ...createS3BrandingAdapter(env, client, signUrl),
  };
}

export type OrderStorageAdapter = ReturnType<typeof createS3StorageAdapter>;
