import { REDACTED_CUSTOMER_NAME } from '@printdesk/contracts';
import { buildStagingRootPrefix, buildTemporaryUploadKey } from '@printdesk/server-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  processExpiredUploadSessions,
  processNextDueCleanupJob,
  runWorkerSweep,
  startWorker,
  startWorkerLoop,
} from '../index.js';
import { createWorkerTestHarness } from './workerHarness.js';

describe('Phase 06D expiry cleanup, isolation, partial retries, and worker shutdown', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('purges all expired order assets while preserving branding, other shops, and active orders', async () => {
    const h = createWorkerTestHarness();
    const expiredItem = h.seedOrderWithFile({
      shopId: 'shop_1',
      orderId: 'ord_exp',
      expiresInMs: 1_000,
    });
    const activeItem = h.seedOrderWithFile({
      shopId: 'shop_1',
      orderId: 'ord_live',
      expiresInMs: 100_000,
    });
    const otherShop = h.seedOrderWithFile({
      shopId: 'shop_2',
      orderId: 'ord_other',
      expiresInMs: 1_000,
    });

    const prefix1 = `${h.rootPrefix}/shops/shop_1/orders/ord_exp`;
    h.s3Objects.set(`${prefix1}/originals/a1`, { eTag: 'e1', versionId: 'v1', size: 10 });
    h.s3Objects.set(`${prefix1}/previews/p1`, { eTag: 'e2', versionId: 'v2', size: 10 });
    h.s3Objects.set(`${prefix1}/additional/ad1`, { eTag: 'e3', versionId: 'v3', size: 10 });
    h.s3Objects.set(`${prefix1}/outputs/out1`, { eTag: 'e4', versionId: 'v4', size: 10 });

    const brandingKey = `${h.rootPrefix}/shops/shop_1/branding/logo.svg`;
    h.s3Objects.set(brandingKey, { eTag: 'brand', versionId: null, size: 50 });

    await h.persistence.cleanup.enqueueCleanupJobIdempotent({
      shopId: 'shop_1',
      orderId: 'ord_exp',
      orderPrefix: prefix1,
      runAt: expiredItem.file.createdAt,
    });
    // Duplicate enqueue call keeps exactly 1 CleanupJob
    await h.persistence.cleanup.enqueueCleanupJobIdempotent({
      shopId: 'shop_1',
      orderId: 'ord_exp',
      orderPrefix: prefix1,
      runAt: expiredItem.file.createdAt,
    });
    expect(h.cleanupJobs).toHaveLength(1);

    h.advanceMs(2_000);

    // Partial deletion failure preserves job + file references and schedules retry
    h.setFailPrefixDelete(true);
    const deps = {
      persistence: h.persistence,
      storage: h.storage,
      logger: h.logger,
      baseRetryMs: 5_000,
      now: h.getNow,
    };
    expect(await processNextDueCleanupJob(deps)).toBe(true);
    expect(h.cleanupJobs[0]?.status).toBe('RETRYING');
    expect(expiredItem.file.stagingKey).toBeTruthy();

    // Retry after backoff completes verified deletion
    h.setFailPrefixDelete(false);
    h.advanceMs(6_000);
    expect(await processNextDueCleanupJob(deps)).toBe(true);
    expect(expiredItem.stagingKey.startsWith(`${buildStagingRootPrefix(h.rootPrefix)}/`)).toBe(
      true,
    );
    expect(`${prefix1}/originals/a1`.startsWith(`${buildStagingRootPrefix(h.rootPrefix)}/`)).toBe(
      false,
    );
    expect(h.cleanupJobs[0]?.status).toBe('COMPLETED');
    expect(h.cleanupJobs[0]?.verifiedEmpty).toBe(true);
    const scrubbedOrder = h.orders.find((o) => o.id === 'ord_exp');
    expect(scrubbedOrder?.storageCleanupStatus).toBe('VERIFIED');
    expect(scrubbedOrder?.customerName).toBe(REDACTED_CUSTOMER_NAME);
    expect(scrubbedOrder?.printInstructions).toBe('');
    expect(expiredItem.file.stagingKey).toBeNull();
    expect(expiredItem.file.originalFilename).toBe(`removed.${expiredItem.file.extension}`);
    expect(h.s3Objects.has(expiredItem.stagingKey)).toBe(false);
    expect(h.s3Objects.has(`${prefix1}/outputs/out1`)).toBe(false);

    // Branding, active sibling order, and other shop stay untouched
    expect(h.s3Objects.has(brandingKey)).toBe(true);
    expect(h.s3Objects.has(activeItem.stagingKey)).toBe(true);
    expect(h.s3Objects.has(otherShop.stagingKey)).toBe(true);
  });

  it('rejects cross-shop/branding cleanup prefixes, purges abandoned sessions, and handles concurrent sweeps safely', async () => {
    const h = createWorkerTestHarness();
    const expiredItem = h.seedOrderWithFile({
      shopId: 'shop_1',
      orderId: 'ord_bad_prefix',
      expiresInMs: 0,
    });
    const badJob = await h.persistence.cleanup.enqueueCleanupJobIdempotent({
      shopId: 'shop_1',
      orderId: 'ord_bad_prefix',
      orderPrefix: `${h.rootPrefix}/shops/shop_1/branding`,
      runAt: expiredItem.file.createdAt,
    });
    await processNextDueCleanupJob({
      persistence: h.persistence,
      storage: h.storage,
      logger: h.logger,
      now: h.getNow,
    });
    expect(badJob.status).not.toBe('COMPLETED');
    expect(h.s3Objects.has(expiredItem.stagingKey)).toBe(true);

    // Abandoned session cleanup keeps session open on partial delete failure until verified empty
    const staleKey = buildTemporaryUploadKey(h.rootPrefix, 'shop_1', 'stg_aband', 'up_1');
    h.s3Objects.set(staleKey, { eTag: 'e-ab', versionId: null, size: 120 });
    h.sessions.push({
      id: 'sess_abandoned_1',
      shopId: 'shop_1',
      idempotencyKey: 'idem_abandoned_1234',
      requestFingerprint: 'fp',
      customerName: 'A',
      printInstructions: '',
      expiryHours: 24,
      status: 'INITIATED',
      expectedFiles: [
        {
          clientFileId: 'c1',
          uploadId: 'up_1',
          assetId: 'as_1',
          originalFilename: 'a.pdf',
          extension: 'pdf',
          mimeType: 'application/pdf',
          declaredSizeBytes: 120,
          stagingKey: staleKey,
        },
      ],
      orderId: null,
      commitIdempotencyKey: null,
      recoveryTokenCiphertext: null,
      expiresAt: new Date(h.getNow().getTime() - 1000),
      completedAt: null,
      createdAt: new Date(h.getNow().getTime() - 20_000),
    });

    h.setPartialStagingDeleteKey(staleKey);
    expect(
      await processExpiredUploadSessions({
        persistence: h.persistence,
        storage: h.storage,
        logger: h.logger,
        now: h.getNow,
      }),
    ).toBe(0);
    expect(h.sessions[0]?.status).toBe('INITIATED');

    h.setPartialStagingDeleteKey(null);
    const summary = await runWorkerSweep({
      persistence: h.persistence,
      storage: h.storage,
      scanner: h.scanner,
      logger: h.logger,
      concurrency: 3,
      pollIntervalMs: 1000,
      scanEnabled: true,
      now: h.getNow,
    });
    expect(summary.abandonedSessionsCleaned).toBe(1);
    expect(h.sessions[0]?.status).toBe('EXPIRED');
    expect(h.sessions[0]?.customerName).toBe(REDACTED_CUSTOMER_NAME);
    expect(h.sessions[0]?.expectedFiles).toEqual([]);
    expect(h.s3Objects.has(staleKey)).toBe(false);
  });

  it('drains active loop sweep before graceful shutdown and gates live scans when disabled', async () => {
    const h = createWorkerTestHarness();
    const connect = vi.fn().mockResolvedValue(undefined);
    const disconnect = vi.fn().mockResolvedValue(undefined);

    const w = await startWorker(
      {
        NODE_ENV: 'test',
        LOG_LEVEL: 'error',
        MONGODB_URI: 'mongodb://127.0.0.1:27017',
        MONGODB_DB_NAME: 'printdesk_worker_test',
      },
      false,
      {
        mongoLifecycle: { connect, disconnect },
        persistence: h.persistence,
        storage: h.storage,
        scanner: h.scanner,
      },
    );
    expect(await w.runOnce()).toEqual({
      scansProcessed: 0,
      cleanupsProcessed: 0,
      abandonedSessionsCleaned: 0,
    });
    await w.shutdown('SIGTERM');
    expect(disconnect).toHaveBeenCalledTimes(1);

    const deleteByOrderScoped = vi.fn().mockResolvedValue(2);
    const baseDeps = {
      persistence: { ...h.persistence, layouts: { deleteByOrderScoped } as never },
      storage: h.storage,
      scanner: h.scanner,
      logger: h.logger,
      concurrency: 1,
      now: h.getNow,
    };
    const loop = startWorkerLoop({ ...baseDeps, pollIntervalMs: 5, scanEnabled: false });
    await new Promise((r) => setTimeout(r, 20));
    await loop.stop();

    h.seedOrderWithFile({ shopId: 'shop_lay', orderId: 'ord_lay', expiresInMs: 1_000 });
    h.advanceMs(2_000);
    await runWorkerSweep({ ...baseDeps, pollIntervalMs: 1000 });
    expect(deleteByOrderScoped).toHaveBeenCalledWith('shop_lay', 'ord_lay');
  });
});
