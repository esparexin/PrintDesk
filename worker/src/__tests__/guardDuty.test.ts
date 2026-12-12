import { GUARDDUTY_SCAN_TAG_KEY, createGuardDutyS3Inspector } from '@printdesk/server-core';
import { describe, expect, it, vi } from 'vitest';
import { createGuardDutyMalwareScanner, runWorkerSweep, startWorker } from '../index.js';
import { createWorkerTestHarness } from './workerHarness.js';

const TEST_S3_ENV = {
  region: 'ap-south-1',
  bucketName: 'printdesk-private-test',
  prefix: 'printdesk/development',
  accessKeyId: undefined,
  secretAccessKey: undefined,
};

describe('GuardDuty S3 worker startup gating and scan pipeline integration', () => {
  it('requires valid S3 env for guardduty_s3 and gates live scans when uploads are disabled', async () => {
    const connect = vi.fn().mockResolvedValue(undefined);
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const baseEnv = {
      NODE_ENV: 'test',
      LOG_LEVEL: 'error',
      MALWARE_SCANNER_PROVIDER: 'guardduty_s3',
      MONGODB_URI: 'mongodb://127.0.0.1:27017',
      MONGODB_DB_NAME: 'printdesk_worker_test',
    };

    await expect(startWorker(baseEnv, false, { connect, disconnect })).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      statusCode: 500,
    });

    const h = createWorkerTestHarness();
    h.seedOrderWithFile({ orderId: 'ord_gated' });
    const w = await startWorker(
      {
        ...baseEnv,
        CUSTOMER_UPLOADS_ENABLED: 'false',
        AWS_REGION: 'ap-south-1',
        S3_BUCKET_NAME: 'printdesk-private-test',
        S3_PREFIX: 'printdesk/development',
      },
      false,
      {
        mongoLifecycle: { connect, disconnect },
        persistence: h.persistence,
        storage: h.storage,
      },
    );
    const summary = await w.runOnce();
    expect(summary.scansProcessed).toBe(0);
    await w.shutdown('SIGTERM');
  });

  it('backs off pending GuardDuty scans, promotes NO_THREATS_FOUND, purges THREATS_FOUND, and fails version mismatches', async () => {
    const tagByKey = new Map<string, Array<{ Key: string; Value: string }>>();
    const inspector = createGuardDutyS3Inspector(TEST_S3_ENV, {
      client: {
        send: vi.fn(async (cmd: { input?: { Key?: string; VersionId?: string } }) => {
          if (cmd.input?.VersionId === 'ver-stale') {
            return { VersionId: 'ver-replaced', TagSet: [] };
          }
          return {
            VersionId: cmd.input?.VersionId,
            TagSet: tagByKey.get(cmd.input?.Key ?? '') ?? [],
          };
        }),
      } as unknown as NonNullable<Parameters<typeof createGuardDutyS3Inspector>[1]>['client'],
    });

    const h = createWorkerTestHarness();
    const cleanItem = h.seedOrderWithFile({ orderId: 'ord_gd_clean', versionId: 'ver-c1' });
    const badItem = h.seedOrderWithFile({ orderId: 'ord_gd_bad', versionId: 'ver-b1' });
    const swapItem = h.seedOrderWithFile({ orderId: 'ord_gd_swap', versionId: 'ver-stale' });
    const scanner = createGuardDutyMalwareScanner(inspector);

    const sweepDeps = {
      persistence: h.persistence,
      storage: h.storage,
      scanner,
      logger: h.logger,
      concurrency: 2,
      pollIntervalMs: 1000,
      scanEnabled: true,
      now: h.getNow,
    };

    // Pending tag -> backoff on clean & bad, immediate fail on version mismatch
    await runWorkerSweep(sweepDeps);
    expect(cleanItem.file.scanStatus).toBe('PENDING_SCAN');
    expect(badItem.file.scanStatus).toBe('PENDING_SCAN');
    expect(swapItem.file.scanStatus).toBe('FAILED');
    expect(h.s3Objects.has(swapItem.stagingKey)).toBe(false);

    // Within backoff window -> no duplicate AWS S3 tag requests
    const earlySweep = await runWorkerSweep(sweepDeps);
    expect(earlySweep.scansProcessed).toBe(0);

    // GuardDuty finishes tagging after backoff expires
    tagByKey.set(cleanItem.stagingKey, [
      { Key: GUARDDUTY_SCAN_TAG_KEY, Value: 'NO_THREATS_FOUND' },
    ]);
    tagByKey.set(badItem.stagingKey, [{ Key: GUARDDUTY_SCAN_TAG_KEY, Value: 'THREATS_FOUND' }]);
    h.advanceMs(15_000);

    await runWorkerSweep(sweepDeps);
    expect(cleanItem.file.scanStatus).toBe('CLEAN');
    expect(cleanItem.file.storageKey).toBe(
      `printdesk/development/shops/shop_1/orders/ord_gd_clean/originals/${cleanItem.file.assetId}`,
    );
    expect(h.s3Objects.has(cleanItem.stagingKey)).toBe(false);

    expect(badItem.file.scanStatus).toBe('INFECTED');
    expect(badItem.file.storageKey).toBeNull();
    expect(h.s3Objects.has(badItem.stagingKey)).toBe(false);
  });
});
