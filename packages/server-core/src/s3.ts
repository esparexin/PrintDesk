import {
  CopyObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { FILE_UPLOAD_POLICY } from '@printdesk/contracts';
import type { S3Env } from './env.js';
import {
  AppError,
  createConflictError,
  createNotFoundError,
  createServiceUnavailableError,
  createValidationError,
} from './errors.js';
import { deleteOrderAssetVersionAware, deleteOrderPrefixVersionAware } from './s3Deletion.js';
import {
  assertAssetAccessAllowed,
  assertAssetScanClean,
  assertOrderStorageKey,
  assertSafeS3Prefix,
  buildOrderAssetKey,
  buildTemporaryUploadKey,
} from './s3Keys.js';
import type {
  AuthenticatedS3StreamInput,
  PresignedUploadGrant,
  PresignedUploadInput,
  PromoteUploadInput,
  S3AdapterOptions,
  S3AssetStreamResult,
} from './s3Types.js';

const BYTE_RANGE_PATTERN = /^bytes=\d+-\d*$|^bytes=-\d+$/;

function matchesProviderError(error: unknown, httpStatus: number, ...names: string[]): boolean {
  const errName = error instanceof Error ? error.name : '';
  const status =
    typeof error === 'object' && error !== null && '$metadata' in error
      ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
      : undefined;
  return status === httpStatus || names.includes(errName);
}

function mapProviderFailure(context: string, error: unknown): AppError {
  if (error instanceof AppError) return error;
  return createServiceUnavailableError(context, 'Storage service temporarily unavailable', error);
}

function createS3Client(env: S3Env, injected?: S3Client): S3Client {
  if (injected) return injected;
  return new S3Client({
    region: env.region,
    ...(env.accessKeyId && env.secretAccessKey
      ? { credentials: { accessKeyId: env.accessKeyId, secretAccessKey: env.secretAccessKey } }
      : {}),
  });
}

export function createS3StorageAdapter(env: S3Env, options: S3AdapterOptions = {}) {
  const rootPrefix = assertSafeS3Prefix(env.prefix);
  const client = createS3Client(env, options.client);
  const signUrl = options.signUrl ?? getSignedUrl;

  async function createPresignedUpload(input: PresignedUploadInput): Promise<PresignedUploadGrant> {
    const now = input.now ?? new Date();
    assertAssetAccessAllowed(input.expiresAt, now);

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

    const remainingSec = Math.floor((input.expiresAt.getTime() - now.getTime()) / 1000);
    if (remainingSec < 1) {
      assertAssetAccessAllowed(input.expiresAt, new Date(input.expiresAt.getTime()));
    }
    const requestedTtl = input.ttlSeconds ?? FILE_UPLOAD_POLICY.defaultPresignedUploadTtlSeconds;
    const boundedTtl = Math.max(
      1,
      Math.min(requestedTtl, FILE_UPLOAD_POLICY.maxPresignedUploadTtlSeconds, remainingSec),
    );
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
        requiredHeaders: { 'content-type': contentType, 'if-none-match': '*' },
      };
    } catch (error) {
      throw mapProviderFailure('S3 presigned upload initialization failed', error);
    }
  }

  async function promoteVerifiedUpload(input: PromoteUploadInput): Promise<{ key: string }> {
    assertAssetAccessAllowed(input.expiresAt, input.now ?? new Date());
    assertAssetScanClean(input.scanStatus);

    const stagingKey = buildTemporaryUploadKey(
      rootPrefix,
      input.shopId,
      input.orderId,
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
      await client.send(
        new CopyObjectCommand({
          Bucket: env.bucketName,
          CopySource: `${env.bucketName}/${stagingKey}`,
          Key: targetKey,
          IfNoneMatch: '*',
        }),
      );
      await deleteOrderAssetVersionAware(client, env.bucketName, rootPrefix, stagingKey);
      return { key: targetKey };
    } catch (error) {
      if (matchesProviderError(error, 412, 'PreconditionFailed')) {
        throw createConflictError('Accepted asset already exists and cannot be overwritten');
      }
      if (matchesProviderError(error, 404, 'NoSuchKey', 'NotFound')) {
        throw createNotFoundError('Uploaded staging object not found');
      }
      throw mapProviderFailure('S3 verified upload promotion failed', error);
    }
  }

  async function openAuthenticatedAssetStream(
    input: AuthenticatedS3StreamInput,
  ): Promise<S3AssetStreamResult> {
    assertAssetAccessAllowed(input.expiresAt, input.now ?? new Date());
    assertOrderStorageKey(rootPrefix, input.key, false);
    assertAssetScanClean(input.scanStatus);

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
      throw mapProviderFailure('S3 authenticated streaming failed', error);
    }
  }

  async function headOrderAsset(input: {
    key: string;
  }): Promise<{ exists: boolean; size: number | null }> {
    assertOrderStorageKey(rootPrefix, input.key, true);
    try {
      const res = await client.send(
        new HeadObjectCommand({ Bucket: env.bucketName, Key: input.key }),
      );
      return { exists: true, size: res.ContentLength ?? null };
    } catch (error) {
      if (matchesProviderError(error, 404, 'NotFound', 'NoSuchKey')) {
        return { exists: false, size: null };
      }
      throw mapProviderFailure('S3 head object check failed', error);
    }
  }

  return {
    rootPrefix,
    createPresignedUpload,
    promoteVerifiedUpload,
    openAuthenticatedAssetStream,
    headOrderAsset,
    deleteOrderAsset: (input: { key: string }) =>
      deleteOrderAssetVersionAware(client, env.bucketName, rootPrefix, input.key),
    deleteOrderAssetsByPrefix: (input: { orderPrefix: string }) =>
      deleteOrderPrefixVersionAware(client, env.bucketName, rootPrefix, input.orderPrefix),
  };
}
