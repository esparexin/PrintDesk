import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { S3Env } from './env.js';
import { createNotFoundError, createValidationError } from './errors.js';
import {
  assertOrderStorageKey,
  mapS3ProviderFailure,
  matchesProviderError,
  normalizeETag,
} from './s3Keys.js';
import type { HeadOrderAssetResult } from './s3Types.js';

export function createS3Client(env: S3Env, injected?: S3Client): S3Client {
  if (injected) return injected;
  return new S3Client({
    region: env.region,
    ...(env.accessKeyId && env.secretAccessKey
      ? { credentials: { accessKeyId: env.accessKeyId, secretAccessKey: env.secretAccessKey } }
      : {}),
  });
}

export async function inspectOrderAssetHead(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  key: string,
): Promise<HeadOrderAssetResult> {
  assertOrderStorageKey(rootPrefix, key, true);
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
    throw mapS3ProviderFailure('S3 head object check failed', error);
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
  assertOrderStorageKey(rootPrefix, key, true);
  if (!key.includes('/staging/')) {
    throw createValidationError('Header inspection requires a temporary staging key');
  }
  const capped = Math.max(1, Math.min(maxBytes, 512));
  try {
    const res = await client.send(
      new GetObjectCommand({ Bucket: bucketName, Key: key, Range: `bytes=0-${capped - 1}` }),
    );
    if (!res.Body) return new Uint8Array(0);
    return await res.Body.transformToByteArray();
  } catch (error) {
    if (matchesProviderError(error, 404, 'NotFound', 'NoSuchKey')) {
      throw createNotFoundError('Uploaded staging object not found');
    }
    if (matchesProviderError(error, 416, 'InvalidRange')) {
      return new Uint8Array(0);
    }
    throw mapS3ProviderFailure('S3 staging header read failed', error);
  }
}
