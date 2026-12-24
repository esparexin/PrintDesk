import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectVersionsCommand,
  type ObjectIdentifier,
  type S3Client,
} from '@aws-sdk/client-s3';
import { createServiceUnavailableError } from './errors.js';
import {
  assertOrderDeletionPrefix,
  assertOrderStorageKey,
  assertShopBrandingKey,
  buildShopBrandingPrefix,
  mapS3ProviderFailure,
} from './s3Keys.js';
import type { DeleteOrderAssetResult } from './s3Types.js';

async function listMatchingIdentifiers(
  client: S3Client,
  bucketName: string,
  assertKey: (key: string) => void,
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
        assertKey(entry.Key);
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
  assertKey: (key: string) => void,
  targetPrefix: string,
  exactKey?: string,
): Promise<DeleteOrderAssetResult> {
  const identifiers = await listMatchingIdentifiers(
    client,
    bucketName,
    assertKey,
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
    assertKey,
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

export async function deleteSingleStagingObject(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  key: string,
  versionId?: string | null,
): Promise<boolean> {
  assertOrderStorageKey(rootPrefix, key, true);
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucketName,
        Key: key,
        ...(versionId ? { VersionId: versionId } : {}),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export async function deleteOrderAssetVersionAware(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  key: string,
): Promise<DeleteOrderAssetResult> {
  assertOrderStorageKey(rootPrefix, key, true);
  try {
    return await purgeAndVerifyTarget(
      client,
      bucketName,
      (k) => assertOrderStorageKey(rootPrefix, k, true),
      key,
      key,
    );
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
    return await purgeAndVerifyTarget(
      client,
      bucketName,
      (k) => assertOrderStorageKey(rootPrefix, k, true),
      normalizedPrefix,
    );
  } catch (error) {
    throw mapS3ProviderFailure('S3 order prefix deletion failed', error);
  }
}

export async function deleteShopBrandingAssetVersionAware(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  shopId: string,
  key: string,
): Promise<DeleteOrderAssetResult> {
  assertShopBrandingKey(rootPrefix, shopId, key, true);
  try {
    return await purgeAndVerifyTarget(
      client,
      bucketName,
      (k) => assertShopBrandingKey(rootPrefix, shopId, k, true),
      key,
      key,
    );
  } catch (error) {
    throw mapS3ProviderFailure('S3 branding deletion failed', error);
  }
}

export async function deleteShopBrandingPrefixVersionAware(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  shopId: string,
): Promise<DeleteOrderAssetResult> {
  const prefix = `${buildShopBrandingPrefix(rootPrefix, shopId)}/`;
  try {
    return await purgeAndVerifyTarget(
      client,
      bucketName,
      (k) => assertShopBrandingKey(rootPrefix, shopId, k, false),
      prefix,
    );
  } catch (error) {
    throw mapS3ProviderFailure('S3 shop branding purge failed', error);
  }
}
