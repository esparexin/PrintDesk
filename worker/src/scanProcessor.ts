import { randomUUID } from 'node:crypto';
import { AppError, buildOrderRootPrefix } from '@printdesk/server-core';
import type { MalwareScanVerdict } from './scanner.js';
import {
  failFileAndDeleteStaging,
  sanitizeFailureReason,
  scheduleRetryAndPurgeIfExhausted,
  type ScanProcessorDeps,
} from './scanHelpers.js';

export type { ScanProcessorDeps } from './scanHelpers.js';

const DEFAULT_LEASE_MS = 60_000;

/**
 * Atomically claims one pending staged file, verifies identity and expiry, and promotes only CLEAN assets.
 */
export async function processNextPendingScanFile(deps: ScanProcessorDeps): Promise<boolean> {
  const getNow = deps.now ?? (() => new Date());
  const leaseMs = deps.leaseMs ?? DEFAULT_LEASE_MS;
  const now = getNow();
  const claimToken = randomUUID();

  const file = await deps.persistence.orders.claimPendingScanFileAtomically({
    now,
    leaseUntil: new Date(now.getTime() + leaseMs),
    claimToken,
  });
  if (!file) return false;

  const scoped = await deps.persistence.orders.findOrderByIdScoped(file.shopId, file.orderId);
  if (!scoped) {
    await failFileAndDeleteStaging(deps, file, 'FAILED', 'Order metadata unavailable', claimToken);
    return true;
  }

  if (now >= scoped.order.expiresAt) {
    await deps.persistence.cleanup.enqueueCleanupJobIdempotent({
      shopId: file.shopId,
      orderId: file.orderId,
      orderPrefix: buildOrderRootPrefix(deps.storage.rootPrefix, file.shopId, file.orderId),
      runAt: scoped.order.expiresAt,
    });
    await failFileAndDeleteStaging(
      deps,
      file,
      'FAILED',
      'Order expired before security scan completed',
      claimToken,
    );
    return true;
  }

  if (!file.stagingKey || !file.eTag) {
    await failFileAndDeleteStaging(
      deps,
      file,
      'FAILED',
      'Missing staging object identity',
      claimToken,
    );
    return true;
  }

  try {
    const head = await deps.storage.headOrderAsset({ key: file.stagingKey });
    if (
      !head.exists ||
      head.eTag !== file.eTag ||
      (file.versionId && head.versionId !== file.versionId)
    ) {
      await failFileAndDeleteStaging(
        deps,
        file,
        'FAILED',
        'Staged file identity mismatch or missing object',
        claimToken,
      );
      return true;
    }

    let verdict: MalwareScanVerdict;
    try {
      verdict = await deps.scanner.scanStagedObject({
        shopId: file.shopId,
        orderId: file.orderId,
        fileId: file.id,
        assetId: file.assetId,
        stagingKey: file.stagingKey,
        eTag: file.eTag,
        versionId: file.versionId,
        mimeType: file.mimeType,
        extension: file.extension,
        sizeBytes: file.sizeBytes,
      });
    } catch (scanErr) {
      if (
        scanErr instanceof AppError &&
        (scanErr.code === 'CONFLICT' ||
          scanErr.code === 'FORBIDDEN' ||
          scanErr.code === 'VALIDATION_ERROR')
      ) {
        throw scanErr;
      }
      verdict = {
        status: 'RETRYABLE_ERROR',
        reason: sanitizeFailureReason(scanErr, 'Malware scan request failed'),
      };
    }

    if (verdict.status === 'CLEAN') {
      const promoNow = getNow();
      if (promoNow >= scoped.order.expiresAt) {
        await failFileAndDeleteStaging(
          deps,
          file,
          'FAILED',
          'Order expired during security scan',
          claimToken,
        );
        return true;
      }

      const promoted = await deps.storage.promoteVerifiedUpload({
        shopId: file.shopId,
        orderId: file.orderId,
        uploadId: file.uploadId,
        assetId: file.assetId,
        stagingKey: file.stagingKey,
        expectedETag: file.eTag,
        ...(file.versionId ? { expectedVersionId: file.versionId } : {}),
        stage: 'originals',
        scanStatus: 'CLEAN',
        expiresAt: scoped.order.expiresAt,
        now: promoNow,
      });

      const saved = await deps.persistence.orders.updateFileScanOutcome({
        fileId: file.id,
        shopId: file.shopId,
        scanStatus: 'CLEAN',
        stage: 'originals',
        storageKey: promoted.key,
        ...(promoted.stagingDeleted ? { stagingKey: null } : {}),
        failureReason: null,
        expectedClaimToken: claimToken,
      });
      if (!saved) return true;
      return true;
    }

    if (verdict.status === 'INFECTED') {
      await failFileAndDeleteStaging(deps, file, 'INFECTED', verdict.reason, claimToken);
      return true;
    }

    if (verdict.status === 'UNSUPPORTED' || verdict.status === 'INCONCLUSIVE') {
      await failFileAndDeleteStaging(deps, file, 'FAILED', verdict.reason, claimToken);
      return true;
    }

    await scheduleRetryAndPurgeIfExhausted(deps, file, claimToken, verdict.reason);
    return true;
  } catch (error) {
    if (
      error instanceof AppError &&
      (error.code === 'CONFLICT' || error.code === 'FORBIDDEN' || error.code === 'VALIDATION_ERROR')
    ) {
      await failFileAndDeleteStaging(deps, file, 'FAILED', error.publicMessage, claimToken);
      return true;
    }
    const safeReason = sanitizeFailureReason(error, 'Scan processing error');
    deps.logger.warn('Transient scan processing failure', { fileId: file.id, error: safeReason });
    await scheduleRetryAndPurgeIfExhausted(deps, file, claimToken, safeReason);
    return true;
  }
}
