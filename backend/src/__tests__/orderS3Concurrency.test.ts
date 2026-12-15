import { describe, expect, it, vi } from 'vitest';
import {
  buildOrderAssetKey,
  buildTemporaryUploadKey,
  type ExpectedUploadFileInput,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import { createOrLoadCommittedOrder } from '../services/orderCommit.js';
import { verifyStagingFilesForOrder } from '../services/orderVerification.js';
import { MAGIC_HEADERS } from './fileFixtures.js';

describe('Phase 04 concurrent S3 partial failure and idempotency safety', () => {
  it('deletes invalid staging objects on verification failure and retries promotion without duplicate orders', async () => {
    const filesSpec: ExpectedUploadFileInput[] = [0, 1].map((n) => ({
      assetId: `as_retry_${n}`,
      clientFileId: `cf_retry_${n}`,
      uploadId: `up_retry_${n}`,
      originalFilename: `page-${n}.png`,
      extension: 'png',
      mimeType: 'image/png',
      declaredSizeBytes: 512,
      stagingKey: buildTemporaryUploadKey('printdesk/test', 'shop_9', 'stg_r', `up_retry_${n}`),
    }));

    const removedKeys: string[] = [];
    const promotedKeys: string[] = [];
    let failPromoteOnce = true;

    const storage = {
      rootPrefix: 'printdesk/test',
      headOrderAsset: vi.fn(async () => ({
        exists: true,
        size: 512,
        eTag: 'et1',
        versionId: 'v1',
      })),
      readStagingByteRange: vi.fn(async ({ key }: { key: string }) =>
        key.endsWith('up_retry_0') ? MAGIC_HEADERS.png : new Uint8Array([0, 1, 2, 3]),
      ),
      deleteOrderAsset: vi.fn(async ({ key }: { key: string }) => void removedKeys.push(key)),
      promoteVerifiedUpload: vi.fn(
        async (input: { shopId: string; orderId: string; assetId: string }) => {
          const permanentKey = buildOrderAssetKey(
            'printdesk/test',
            input.shopId,
            input.orderId,
            'originals',
            input.assetId,
          );
          promotedKeys.push(permanentKey);
          if (failPromoteOnce && input.assetId === 'as_retry_1') {
            failPromoteOnce = false;
            throw new Error('Transient S3 promote failure');
          }
          return { key: permanentKey, stagingDeleted: true };
        },
      ),
    } as unknown as OrderStorageAdapter;

    const uploadSession = {
      id: 'sess_retry',
      shopId: 'shop_9',
      customerName: 'Kavya',
      printInstructions: '',
      expiryHours: 24 as const,
      downloadAuthorized: false,
      status: 'INITIATED' as const,
      initIdempotencyKey: 'init_retry',
      commitIdempotencyKey: 'commit_retry',
      recoveryTokenCiphertext: null,
      orderId: null,
      expiresAt: new Date(Date.now() + 60_000),
      expectedFiles: filesSpec,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await expect(verifyStagingFilesForOrder(storage, uploadSession)).rejects.toThrow();
    expect(removedKeys).toEqual([filesSpec[1]!.stagingKey]);

    let committed: {
      order: Record<string, unknown>;
      files: Array<Record<string, unknown>>;
    } | null = null;
    const orderRepo = {
      findOrderByUploadSessionId: vi.fn(async () => committed),
      allocateOrderNumber: vi.fn(async () => 'PD-902'),
      createOrderWithFiles: vi.fn(
        async (input: { expiresAt: Date; files: Array<Record<string, unknown>> }) => {
          committed = {
            order: { id: 'ord_r', shopId: 'shop_9', expiresAt: input.expiresAt },
            files: input.files.map((row, idx) => ({
              ...row,
              id: `file_${idx}`,
              orderId: 'ord_r',
              shopId: 'shop_9',
              scanStatus: 'PENDING_SCAN',
            })),
          };
          return committed;
        },
      ),
      updateFileScanOutcome: vi.fn(
        async (input: { fileId: string; scanStatus: string; storageKey?: string }) => {
          const target = committed!.files.find((row) => row.id === input.fileId)!;
          target.scanStatus = input.scanStatus;
          if (input.storageKey) target.storageKey = input.storageKey;
          return target;
        },
      ),
    } as unknown as Parameters<typeof createOrLoadCommittedOrder>[0];

    vi.spyOn(storage, 'readStagingByteRange').mockResolvedValue(MAGIC_HEADERS.png);
    await expect(
      createOrLoadCommittedOrder(orderRepo, storage, uploadSession, 'tok_hash', new Date()),
    ).rejects.toThrow('Transient S3 promote failure');
    expect(orderRepo.createOrderWithFiles).toHaveBeenCalledTimes(1);

    promotedKeys.length = 0;
    const retried = await createOrLoadCommittedOrder(
      orderRepo,
      storage,
      uploadSession,
      'tok_hash',
      new Date(),
    );
    expect(orderRepo.createOrderWithFiles).toHaveBeenCalledTimes(1);
    expect(promotedKeys).toHaveLength(1);
    expect(promotedKeys[0]).toContain('as_retry_1');
    expect(retried.files.every((row) => row.scanStatus === 'VALIDATED')).toBe(true);
  });
});
