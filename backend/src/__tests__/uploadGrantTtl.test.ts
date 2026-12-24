import { describe, expect, it, vi } from 'vitest';
import type { OrderStorageAdapter } from '@printdesk/server-core';
import { issuePresignedUploadGrants } from '../services/uploadGrants.js';

describe('Upload presigned grant TTL scaling', () => {
  it('scales presigned upload TTL up to 300s for larger batches while keeping small batches at 120s', async () => {
    const ttls: number[] = [];
    const mockStorage = {
      rootPrefix: 'printdesk/test',
      createPresignedUpload: vi.fn(async (input: { ttlSeconds?: number }) => {
        ttls.push(input.ttlSeconds ?? 0);
        return {
          uploadUrl: 'https://s3.invalid/up',
          key: 'k',
          expiresInSeconds: input.ttlSeconds ?? 0,
          uploadExpiresAt: new Date(Date.now() + 300_000),
          requiredHeaders: {},
        };
      }),
    } as unknown as OrderStorageAdapter;
    const now = new Date('2026-12-24T00:00:00.000Z');
    const makeSession = (id: string, filename: string, declaredSizeBytes: number) => ({
      id,
      shopId: 'shop_1',
      customerName: 'A',
      printInstructions: '',
      expiryHours: 24 as const,
      downloadAuthorized: false,
      status: 'INITIATED' as const,
      initIdempotencyKey: `init_${id}`,
      commitIdempotencyKey: null,
      recoveryTokenCiphertext: null,
      orderId: null,
      expiresAt: new Date(now.getTime() + 900_000),
      createdAt: now,
      updatedAt: now,
      expectedFiles: [
        {
          clientFileId: `c_${id}`,
          uploadId: `u_${id}`,
          assetId: `a_${id}`,
          originalFilename: filename,
          extension: 'pdf' as const,
          mimeType: 'application/pdf' as const,
          declaredSizeBytes,
          stagingKey: `printdesk/test/staging/shops/shop_1/orders/stg_1/u_${id}`,
        },
      ],
    });

    await issuePresignedUploadGrants(
      mockStorage,
      'shop_1',
      makeSession('s1', 'small.pdf', 1024 * 1024),
      now,
    );
    await issuePresignedUploadGrants(
      mockStorage,
      'shop_1',
      makeSession('s2', 'large.pdf', 25 * 1024 * 1024),
      now,
    );
    expect(ttls).toEqual([120, 300]);
  });
});
