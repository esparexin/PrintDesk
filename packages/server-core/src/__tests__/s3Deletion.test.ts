import { DeleteObjectsCommand, ListObjectVersionsCommand, S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import {
  AppError,
  assertOrderDeletionPrefix,
  buildOrderAssetKey,
  buildOrderRootPrefix,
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
const makeAdapter = (send: ReturnType<typeof vi.fn>) =>
  createS3StorageAdapter(DEV_S3_ENV, { client: { send } as unknown as S3Client });

describe('server-core version-aware and idempotent S3 deletion', () => {
  const assetKey = buildOrderAssetKey(
    'printdesk/development',
    'shop_1',
    'ord_1',
    'originals',
    'as_1',
  );
  const orderPrefix = `${buildOrderRootPrefix('printdesk/development', 'shop_1', 'ord_1')}/`;

  it('reports deletedCount = 0 for missing objects without creating delete markers', async () => {
    const sent: unknown[] = [];
    const adapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        sent.push(cmd);
        return { IsTruncated: false, Versions: [], DeleteMarkers: [] };
      }),
    );

    const res = await adapter.deleteOrderAsset({ key: assetKey });
    expect(res).toEqual({ deletedCount: 0, verifiedEmpty: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toBeInstanceOf(ListObjectVersionsCommand);
  });

  it('ignores sibling prefix collisions, purges paginated versions/markers, and verifies emptiness', async () => {
    const siblingKey = `${assetKey}0`;
    let listCall = 0;
    const adapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        if (cmd instanceof ListObjectVersionsCommand) {
          listCall += 1;
          if (listCall === 1) {
            return {
              IsTruncated: true,
              NextKeyMarker: assetKey,
              NextVersionIdMarker: 'v1',
              Versions: [
                { Key: assetKey, VersionId: 'v1' },
                { Key: siblingKey, VersionId: 'v9' },
              ],
              DeleteMarkers: [{ Key: assetKey, VersionId: 'null' }],
            };
          }
          if (listCall === 2) {
            return { IsTruncated: false, Versions: [{ Key: assetKey }] };
          }
          return { IsTruncated: false, Versions: [], DeleteMarkers: [] };
        }
        return cmd instanceof DeleteObjectsCommand ? { Errors: [] } : {};
      }),
    );

    expect(await adapter.deleteOrderAsset({ key: assetKey })).toEqual({
      deletedCount: 3,
      verifiedEmpty: true,
    });
  });

  it('surfaces partial errors and failed post-delete verification cleanly while protecting branding', async () => {
    const partialAdapter = makeAdapter(
      vi.fn(async (cmd: unknown) =>
        cmd instanceof ListObjectVersionsCommand
          ? { IsTruncated: false, Versions: [{ Key: assetKey, VersionId: 'v1' }] }
          : { Errors: [{ Key: assetKey, Code: 'AccessDenied' }] },
      ),
    );
    await expect(partialAdapter.deleteOrderAsset({ key: assetKey })).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      statusCode: 503,
    });

    let calls = 0;
    const leftoverAdapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        if (cmd instanceof ListObjectVersionsCommand) {
          calls += 1;
          return {
            IsTruncated: false,
            Versions: calls === 1 ? [{ Key: assetKey, VersionId: 'v1' }] : [],
            DeleteMarkers: calls > 1 ? [{ Key: assetKey, VersionId: 'dm-stuck' }] : [],
          };
        }
        return { Errors: [] };
      }),
    );
    await expect(leftoverAdapter.deleteOrderAssetsByPrefix({ orderPrefix })).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      statusCode: 503,
    });

    expect(() =>
      assertOrderDeletionPrefix('printdesk/development', 'printdesk/development/shops/shop_1/'),
    ).toThrowError(AppError);

    // Separated temporary staging object is purged safely via deleteOrderAsset
    const stagingKey = buildTemporaryUploadKey('printdesk/development', 'shop_1', 'stg_1', 'up_1');
    let stagingPurged = false;
    const stagingAdapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        if (cmd instanceof ListObjectVersionsCommand) {
          return stagingPurged
            ? { IsTruncated: false, Versions: [], DeleteMarkers: [] }
            : { IsTruncated: false, Versions: [{ Key: stagingKey, VersionId: 'vs-1' }] };
        }
        stagingPurged = true;
        return { Errors: [] };
      }),
    );
    expect(await stagingAdapter.deleteOrderAsset({ key: stagingKey })).toEqual({
      deletedCount: 1,
      verifiedEmpty: true,
    });

    await expect(
      leftoverAdapter.deleteOrderAsset({
        key: 'printdesk/development/shops/shop_1/branding/logo.svg',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });

    const rootPrefixNoSlash = buildOrderRootPrefix('printdesk/development', 'shop_1', 'ord_1');
    let rootListedPrefix = '';
    let rootPurged = false;
    const rootAdapter = makeAdapter(
      vi.fn(async (cmd: unknown) => {
        if (cmd instanceof ListObjectVersionsCommand) {
          rootListedPrefix = cmd.input.Prefix ?? '';
          return rootPurged
            ? { IsTruncated: false, Versions: [], DeleteMarkers: [] }
            : {
                IsTruncated: false,
                Versions: [{ Key: `${rootPrefixNoSlash}/originals/a1`, VersionId: 'v1' }],
              };
        }
        rootPurged = true;
        return { Errors: [] };
      }),
    );
    expect(await rootAdapter.deleteOrderAssetsByPrefix({ orderPrefix: rootPrefixNoSlash })).toEqual(
      {
        deletedCount: 1,
        verifiedEmpty: true,
      },
    );
    expect(rootListedPrefix).toBe(`${rootPrefixNoSlash}/`);
  });
});
