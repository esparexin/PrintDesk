import {
  AppError,
  type Logger,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import type { MalwareScanner } from './scanner.js';

export interface ScanProcessorDeps {
  persistence: Pick<MongoOrderPersistence, 'orders' | 'cleanup'>;
  storage: OrderStorageAdapter;
  scanner: MalwareScanner;
  logger: Logger;
  leaseMs?: number | undefined;
  maxAttempts?: number | undefined;
  baseRetryMs?: number | undefined;
  now?: (() => Date) | undefined;
}

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_BASE_RETRY_MS = 10_000;

/**
 * Extracts a concise, non-sensitive failure description for logs and scan status metadata.
 */
export function sanitizeFailureReason(error: unknown, fallback: string): string {
  if (error instanceof AppError) return error.publicMessage.slice(0, 200);
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.slice(0, 120);
  }
  return fallback;
}

function computeBackoffDate(now: Date, attempts: number, baseMs: number): Date {
  const delayMs = Math.min(baseMs * Math.pow(2, Math.max(0, attempts)), 30 * 60_000);
  return new Date(now.getTime() + delayMs);
}

async function deleteStagingSafely(
  storage: OrderStorageAdapter,
  stagingKey: string | null,
): Promise<boolean> {
  if (!stagingKey) return true;
  try {
    const result = await storage.deleteOrderAsset({ key: stagingKey });
    return result.verifiedEmpty;
  } catch {
    return false;
  }
}

/**
 * Marks a staged file as INFECTED or FAILED under the active claim token and deletes staging.
 */
export async function failFileAndDeleteStaging(
  deps: ScanProcessorDeps,
  file: OrderFileRecord,
  scanStatus: 'INFECTED' | 'FAILED',
  reason: string,
  claimToken: string,
): Promise<void> {
  const updated = await deps.persistence.orders.updateFileScanOutcome({
    fileId: file.id,
    shopId: file.shopId,
    scanStatus,
    failureReason: reason,
    expectedClaimToken: claimToken,
  });
  if (!updated) return;

  const purged = await deleteStagingSafely(deps.storage, file.stagingKey);
  if (purged && file.stagingKey) {
    await deps.persistence.orders.updateFileScanOutcome({
      fileId: file.id,
      shopId: file.shopId,
      scanStatus,
      stagingKey: null,
      failureReason: reason,
    });
  }
}

/**
 * Schedules bounded exponential backoff retry or purges staging if max scan attempts are reached.
 */
export async function scheduleRetryAndPurgeIfExhausted(
  deps: ScanProcessorDeps,
  file: OrderFileRecord,
  claimToken: string,
  reason: string,
): Promise<void> {
  const retryNow = (deps.now ?? (() => new Date()))();
  const baseRetryMs = deps.baseRetryMs ?? DEFAULT_BASE_RETRY_MS;
  const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const outcome = await deps.persistence.orders.recordFileScanRetry({
    fileId: file.id,
    shopId: file.shopId,
    claimToken,
    nextRetryAt: computeBackoffDate(retryNow, file.scanAttempts ?? 0, baseRetryMs),
    maxAttempts,
    failureReason: reason,
  });
  if (outcome === 'EXHAUSTED') {
    await deleteStagingSafely(deps.storage, file.stagingKey);
  }
}
