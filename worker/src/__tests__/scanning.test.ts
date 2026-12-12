import { buildTemporaryUploadKey } from '@printdesk/server-core';
import { describe, expect, it } from 'vitest';
import { createUnconfiguredMalwareScanner, processNextPendingScanFile } from '../index.js';
import { createWorkerTestHarness } from './workerHarness.js';

describe('Phase 06D malware scanning, promotion identity binding, and concurrency safety', () => {
  it('promotes verified CLEAN files, isolates mixed clean/infected orders, and purges infected staging objects', async () => {
    let badKey = '';
    const h = createWorkerTestHarness({
      scannerFn: async (key) =>
        key === badKey
          ? { status: 'INFECTED', reason: 'Malware signature Eicar' }
          : { status: 'CLEAN' },
    });

    const cleanItem = h.seedOrderWithFile({ orderId: 'ord_mix', filename: 'passport.jpg' });
    const badItem = h.seedOrderWithFile({ orderId: 'ord_mix', filename: 'virus.pdf' });
    badKey = badItem.stagingKey;

    const deps = {
      persistence: h.persistence,
      storage: h.storage,
      scanner: h.scanner,
      logger: h.logger,
      now: h.getNow,
    };

    expect(await processNextPendingScanFile(deps)).toBe(true);
    expect(await processNextPendingScanFile(deps)).toBe(true);
    expect(await processNextPendingScanFile(deps)).toBe(false);

    expect(cleanItem.file.scanStatus).toBe('CLEAN');
    expect(cleanItem.file.stage).toBe('originals');
    expect(cleanItem.file.storageKey).toBe(
      `printdesk/development/shops/shop_1/orders/ord_mix/originals/${cleanItem.file.assetId}`,
    );
    expect(cleanItem.file.stagingKey).toBeNull();
    expect(h.s3Objects.has(cleanItem.stagingKey)).toBe(false);
    expect(h.s3Objects.has(cleanItem.file.storageKey!)).toBe(true);

    expect(badItem.file.scanStatus).toBe('INFECTED');
    expect(badItem.file.storageKey).toBeNull();
    expect(badItem.file.stagingKey).toBeNull();
    expect(h.s3Objects.has(badItem.stagingKey)).toBe(false);
  });

  it('rejects ETag/VersionId mismatches, expiry before or during scan, unsupported/inconclusive scans, and never fakes CLEAN', async () => {
    let unsupportedKey = '';
    let inconclusiveKey = '';
    const h = createWorkerTestHarness({
      scannerFn: async (key) => {
        if (key === unsupportedKey) return { status: 'UNSUPPORTED', reason: 'Corrupt stream' };
        if (key === inconclusiveKey) return { status: 'INCONCLUSIVE', reason: 'Scan timed out' };
        if (key.includes('expire_mid')) h.advanceMs(25 * 3600_000);
        return { status: 'CLEAN' };
      },
    });

    const f1 = h.seedOrderWithFile({ filename: 'unsupported.jpg' });
    const f2 = h.seedOrderWithFile({ filename: 'inconclusive.jpg' });
    unsupportedKey = f1.stagingKey;
    inconclusiveKey = f2.stagingKey;
    const f3 = h.seedOrderWithFile({
      filename: 'tampered.jpg',
      eTag: 'expected-etag',
      versionId: 'ver-1',
    });
    h.s3Objects.set(f3.stagingKey, { eTag: 'mutated-etag', versionId: 'ver-2', size: 2048 });

    const deps = {
      persistence: h.persistence,
      storage: h.storage,
      scanner: h.scanner,
      logger: h.logger,
      now: h.getNow,
    };
    await processNextPendingScanFile(deps);
    await processNextPendingScanFile(deps);
    await processNextPendingScanFile(deps);

    expect(f1.file.scanStatus).toBe('FAILED');
    expect(f2.file.scanStatus).toBe('FAILED');
    expect(f3.file.scanStatus).toBe('FAILED');
    expect(h.s3Objects.has(f1.stagingKey)).toBe(false);
    expect(h.s3Objects.has(f2.stagingKey)).toBe(false);
    expect(h.s3Objects.has(f3.stagingKey)).toBe(false);

    // Expiry BEFORE scan and expiry DURING scan both block promotion
    const preExpired = h.seedOrderWithFile({ orderId: 'ord_pre_exp', expiresInMs: 0 });
    await processNextPendingScanFile(deps);
    expect(preExpired.file.scanStatus).toBe('FAILED');
    expect(preExpired.file.storageKey).toBeNull();
    expect(h.cleanupJobs.some((j) => j.orderId === 'ord_pre_exp')).toBe(true);

    const midExp = h.seedOrderWithFile({ orderId: 'ord_expire_mid', expiresInMs: 60_000 });
    midExp.file.stagingKey = buildTemporaryUploadKey(
      h.rootPrefix,
      'shop_1',
      'stg_expire_mid',
      'up_expire_mid',
    );
    h.s3Objects.set(midExp.file.stagingKey, {
      eTag: midExp.file.eTag!,
      versionId: midExp.file.versionId,
      size: 2048,
    });
    await processNextPendingScanFile(deps);
    expect(midExp.file.scanStatus).toBe('FAILED');
    expect(midExp.file.storageKey).toBeNull();

    // Unconfigured scanner NEVER reports CLEAN
    const unconfigured = createUnconfiguredMalwareScanner();
    expect(
      (
        await unconfigured.scanStagedObject({
          shopId: 's',
          orderId: 'o',
          fileId: 'f',
          assetId: 'a',
          stagingKey: 'k',
          eTag: 'e',
          versionId: null,
          mimeType: 'application/pdf',
          extension: 'pdf',
          sizeBytes: 100,
        })
      ).status,
    ).toBe('RETRYABLE_ERROR');
  });

  it('prevents concurrent worker races, recovers expired crash leases with claim fencing, and exhausts retries safely', async () => {
    let releaseFirst!: () => void;
    let markFirstEntered!: () => void;
    const scanGate = new Promise<void>((r) => {
      releaseFirst = r;
    });
    const firstEntered = new Promise<void>((r) => {
      markFirstEntered = r;
    });
    let scanCalls = 0;
    const h = createWorkerTestHarness({
      scannerFn: async () => {
        scanCalls += 1;
        if (scanCalls === 1) {
          markFirstEntered();
          await scanGate;
          return { status: 'RETRYABLE_ERROR', reason: 'Scanner timeout' };
        }
        return { status: 'CLEAN' };
      },
    });

    const item = h.seedOrderWithFile({ orderId: 'ord_race' });
    const deps = {
      persistence: h.persistence,
      storage: h.storage,
      scanner: h.scanner,
      logger: h.logger,
      leaseMs: 5_000,
      maxAttempts: 2,
      baseRetryMs: 1_000,
      now: h.getNow,
    };

    // Concurrent claim: Worker B finds no unlocked file while Worker A holds lease
    const pA = processNextPendingScanFile(deps);
    await firstEntered;
    expect(await processNextPendingScanFile(deps)).toBe(false);
    expect(scanCalls).toBe(1);

    // Advance past lease expiration (Worker A stalled/crashed); Worker C reclaims and promotes cleanly
    h.advanceMs(6_000);
    expect(await processNextPendingScanFile(deps)).toBe(true);
    expect(item.file.scanStatus).toBe('CLEAN');

    // Zombie Worker A returning with stale claimToken cannot overwrite CLEAN with RETRYABLE_ERROR
    releaseFirst();
    await pA;
    expect(item.file.scanStatus).toBe('CLEAN');
    expect(item.file.storageKey).toBeTruthy();

    // Transient scanner failure retries with backoff and fails safely after maxAttempts
    const hFail = createWorkerTestHarness({
      scannerFn: async () => ({ status: 'RETRYABLE_ERROR', reason: '503 scanner busy' }),
    });
    const failing = hFail.seedOrderWithFile({ orderId: 'ord_retry' });
    const failDeps = {
      persistence: hFail.persistence,
      storage: hFail.storage,
      scanner: hFail.scanner,
      logger: hFail.logger,
      maxAttempts: 2,
      baseRetryMs: 1_000,
      now: hFail.getNow,
    };

    await processNextPendingScanFile(failDeps);
    expect(failing.file.scanStatus).toBe('PENDING_SCAN');
    expect(await processNextPendingScanFile(failDeps)).toBe(false); // backoff active
    hFail.advanceMs(1_500);
    await processNextPendingScanFile(failDeps);
    expect(failing.file.scanStatus).toBe('FAILED');
    expect(hFail.s3Objects.has(failing.stagingKey)).toBe(false);
  });
});
