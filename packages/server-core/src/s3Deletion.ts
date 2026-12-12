import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectVersionsCommand,
  type ObjectIdentifier,
  type S3Client,
} from '@aws-sdk/client-s3';
import { AppError, createServiceUnavailableError } from './errors.js';
import { assertOrderDeletionPrefix, assertOrderStorageKey } from './s3Keys.js';

function mapDeletionError(context: string, error: unknown): AppError {
  if (error instanceof AppError) return error;
  return createServiceUnavailableError(context, 'Storage service temporarily unavailable', error);
}

/**
 * Purges every object version and delete marker under a validated order key or prefix.
 */
async function purgeVersionedObjects(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  targetPrefix: string,
  exactKey?: string,
): Promise<number> {
  let deletedCount = 0;
  let keyMarker: string | undefined;
  let versionIdMarker: string | undefined;

  do {
    const listed = await client.send(
      new ListObjectVersionsCommand({
        Bucket: bucketName,
        Prefix: targetPrefix,
        KeyMarker: keyMarker,
        VersionIdMarker: versionIdMarker,
      }),
    );

    const identifiers: ObjectIdentifier[] = [];
    for (const entry of [...(listed.Versions ?? []), ...(listed.DeleteMarkers ?? [])]) {
      if (entry.Key && (!exactKey || entry.Key === exactKey)) {
        assertOrderStorageKey(rootPrefix, entry.Key, true);
        identifiers.push({
          Key: entry.Key,
          ...(entry.VersionId ? { VersionId: entry.VersionId } : {}),
        });
      }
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
      deletedCount += chunk.length;
    }

    keyMarker = listed.IsTruncated ? listed.NextKeyMarker : undefined;
    versionIdMarker = listed.IsTruncated ? listed.NextVersionIdMarker : undefined;
  } while (keyMarker);

  return deletedCount;
}

export async function deleteOrderAssetVersionAware(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  key: string,
): Promise<{ deletedCount: number }> {
  assertOrderStorageKey(rootPrefix, key, true);
  try {
    let deletedCount = await purgeVersionedObjects(client, bucketName, rootPrefix, key, key);
    if (deletedCount === 0) {
      await client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: key }));
      deletedCount = 1;
    }
    return { deletedCount };
  } catch (error) {
    throw mapDeletionError('S3 asset deletion failed', error);
  }
}

export async function deleteOrderPrefixVersionAware(
  client: S3Client,
  bucketName: string,
  rootPrefix: string,
  orderPrefix: string,
): Promise<{ deletedCount: number }> {
  assertOrderDeletionPrefix(rootPrefix, orderPrefix);
  try {
    const deletedCount = await purgeVersionedObjects(client, bucketName, rootPrefix, orderPrefix);
    return { deletedCount };
  } catch (error) {
    throw mapDeletionError('S3 order prefix deletion failed', error);
  }
}
