import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { S3Env } from './env.js';
import {
  createConflictError,
  createNotFoundError,
  createServiceUnavailableError,
} from './errors.js';
import {
  assertOrderStorageKey,
  assertStagingStorageKey,
  mapS3ProviderFailure,
  matchesProviderError,
  normalizeETag,
} from './s3Keys.js';
import type { HeadOrderAssetResult } from './s3Types.js';

export function createS3Client(env: S3Env, injected?: S3Client): S3Client {
  if (injected) return injected;
  return new S3Client({
    region: env.region,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    ...(env.accessKeyId && env.secretAccessKey
      ? { credentials: { accessKeyId: env.accessKeyId, secretAccessKey: env.secretAccessKey } }
      : {}),
  });
}

export async function headS3Object(
  client: S3Client,
  bucketName: string,
  key: string,
  failureContext = 'S3 head object check failed',
): Promise<HeadOrderAssetResult> {
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: bucketName, Key: key }));
    return {
      exists: true,
      size: res.ContentLength ?? null,
      eTag: res.ETag ? normalizeETag(res.ETag) : null,
      versionId: res.VersionId ?? null,
    };
  } catch (error) {
    if (matchesProviderError(error, 404, 'NotFound', 'NoSuchKey')) {
      return { exists: false, size: null, eTag: null, versionId: null };
    }
    throw mapS3ProviderFailure(failureContext, error);
  }
}

export async function inspectOrderAssetHead(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  key: string,
): Promise<HeadOrderAssetResult> {
  assertOrderStorageKey(rootPrefix, key, true);
  return headS3Object(client, bucketName, key);
}

const MAX_RANGE_VALIDATION_BYTES = 8192;

/**
 * Reads a bounded byte range from a temporary staging object for server-side file validation.
 */
export async function readStagingByteRange(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  key: string,
  start: number,
  end: number,
  binding?: {
    expectedETag?: string | null | undefined;
    expectedVersionId?: string | null | undefined;
  },
): Promise<Uint8Array> {
  assertStagingStorageKey(rootPrefix, key);
  const safeStart = Math.max(0, Math.floor(start));
  const safeEnd = Math.max(
    safeStart,
    Math.min(Math.floor(end), safeStart + MAX_RANGE_VALIDATION_BYTES - 1),
  );
  const expectedETag = binding?.expectedETag ? normalizeETag(binding.expectedETag) : undefined;
  const expectedVersionId = binding?.expectedVersionId ?? undefined;
  try {
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucketName,
        Key: key,
        Range: `bytes=${safeStart}-${safeEnd}`,
        ...(expectedETag ? { IfMatch: expectedETag } : {}),
        ...(expectedVersionId ? { VersionId: expectedVersionId } : {}),
      }),
    );
    if (expectedETag && res.ETag && normalizeETag(res.ETag) !== expectedETag) {
      throw createConflictError('Staged object ETag changed during validation');
    }
    if (expectedVersionId && res.VersionId && res.VersionId !== expectedVersionId) {
      throw createConflictError('Staged object VersionId changed during validation');
    }
    if (!res.Body) {
      throw createServiceUnavailableError(
        'S3 staging range read returned empty body',
        'Storage service temporarily unavailable',
      );
    }
    return await res.Body.transformToByteArray();
  } catch (error) {
    if (matchesProviderError(error, 412, 'PreconditionFailed')) {
      throw createConflictError('Staged object ETag changed during validation');
    }
    if (matchesProviderError(error, 404, 'NotFound', 'NoSuchKey', 'NoSuchVersion')) {
      throw createNotFoundError('Uploaded staging object not found');
    }
    if (matchesProviderError(error, 416, 'InvalidRange')) {
      return new Uint8Array(0);
    }
    throw mapS3ProviderFailure('S3 staging range read failed', error);
  }
}

/**
 * Reads only the leading bytes of a staging object for server-side file signature verification.
 */
export async function readStagingByteHeader(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  key: string,
  maxBytes = 64,
): Promise<Uint8Array> {
  const capped = Math.max(1, Math.min(maxBytes, 512));
  return readStagingByteRange(client, bucketName, rootPrefix, key, 0, capped - 1);
}
