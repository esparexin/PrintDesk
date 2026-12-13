import {
  DeleteObjectsCommand,
  ListObjectVersionsCommand,
  type ObjectIdentifier,
  type S3Client,
} from '@aws-sdk/client-s3';
import { createServiceUnavailableError } from './errors.js';
import {
  assertOrderDeletionPrefix,
  assertOrderStorageKey,
  mapS3ProviderFailure,
} from './s3Keys.js';
import type { DeleteOrderAssetResult } from './s3Types.js';

async function listMatchingIdentifiers(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  targetPrefix: string,
  exactKey?: string,
  maxPages?: number,
): Promise<ObjectIdentifier[]> {
  const identifiers: ObjectIdentifier[] = [];
  let keyMarker: string | undefined;
  let versionIdMarker: string | undefined;
  let pages = 0;

  do {
    const listed = await client.send(
      new ListObjectVersionsCommand({
        Bucket: bucketName,
        Prefix: targetPrefix,
        KeyMarker: keyMarker,
        VersionIdMarker: versionIdMarker,
      }),
    );

    for (const entry of [...(listed.Versions ?? []), ...(listed.DeleteMarkers ?? [])]) {
      if (entry.Key && (!exactKey || entry.Key === exactKey)) {
        assertOrderStorageKey(rootPrefix, entry.Key, true);
        identifiers.push({
          Key: entry.Key,
          ...(entry.VersionId ? { VersionId: entry.VersionId } : {}),
        });
      }
    }

    pages += 1;
    keyMarker = listed.IsTruncated ? listed.NextKeyMarker : undefined;
    versionIdMarker = listed.IsTruncated ? listed.NextVersionIdMarker : undefined;
  } while (keyMarker && (!maxPages || pages < maxPages));

  return identifiers;
}

/**
 * Purges every object version and delete marker under a validated key/prefix and verifies emptiness.
 */
async function purgeAndVerifyTarget(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  targetPrefix: string,
  exactKey?: string,
): Promise<DeleteOrderAssetResult> {
  const identifiers = await listMatchingIdentifiers(
    client,
    bucketName,
    rootPrefix,
    targetPrefix,
    exactKey,
  );
  if (identifiers.length === 0) {
    return { deletedCount: 0, verifiedEmpty: true };
  }

  for (let i = 0; i < identifiers.length; i += 1000) {
    const chunk = identifiers.slice(i, i + 1000);
    const res = await client.send(
      new DeleteObjectsCommand({
        Bucket: bucketName,
        Delete: { Objects: chunk, Quiet: true },
      }),
    );
    if (res.Errors && res.Errors.length > 0) {
      throw createServiceUnavailableError('S3 version-aware deletion reported partial errors');
    }
  }

  const remaining = await listMatchingIdentifiers(
    client,
    bucketName,
    rootPrefix,
    targetPrefix,
    exactKey,
    1,
  );
  if (remaining.length > 0) {
    throw createServiceUnavailableError(
      'S3 deletion verification failed: remaining versions or delete markers detected',
    );
  }

  return { deletedCount: identifiers.length, verifiedEmpty: true };
}

export async function deleteOrderAssetVersionAware(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  key: string,
): Promise<DeleteOrderAssetResult> {
  assertOrderStorageKey(rootPrefix, key, true);
  try {
    return await purgeAndVerifyTarget(client, bucketName, rootPrefix, key, key);
  } catch (error) {
    throw mapS3ProviderFailure('S3 asset deletion failed', error);
  }
}

export async function deleteOrderPrefixVersionAware(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  orderPrefix: string,
): Promise<DeleteOrderAssetResult> {
  const normalizedPrefix = assertOrderDeletionPrefix(rootPrefix, orderPrefix);
  try {
    return await purgeAndVerifyTarget(client, bucketName, rootPrefix, normalizedPrefix);
  } catch (error) {
    throw mapS3ProviderFailure('S3 order prefix deletion failed', error);
  }
}
