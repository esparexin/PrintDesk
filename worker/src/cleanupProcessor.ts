import { randomUUID } from 'node:crypto';
import {
  AppError,
  buildOrderRootPrefix,
  type Logger,
  type MongoOrderPersistence,
  type OrderStorageAdapter,
} from '@printdesk/server-core';

export interface CleanupProcessorDeps {
  persistence: Pick<MongoOrderPersistence, 'uploads' | 'orders' | 'cleanup'> &
    Partial<Pick<MongoOrderPersistence, 'layouts'>>;
  storage: OrderStorageAdapter;
  logger: Logger;
  leaseMs?: number | undefined;
  baseRetryMs?: number | undefined;
  now?: (() => Date) | undefined;
}

const DEFAULT_LEASE_MS = 60_000;
const DEFAULT_BASE_RETRY_MS = 15_000;
const STAGING_DELETE_CONCURRENCY = 2;

async function deleteStagingKeysBounded(
  storage: OrderStorageAdapter,
  keys: readonly string[],
): Promise<boolean> {
  if (keys.length === 0) return true;
  let nextIdx = 0;
  let allEmpty = true;
  const runWorker = async () => {
    while (true) {
      const key = keys[nextIdx++];
      if (!key) return;
      const res = await storage.deleteOrderAsset({ key });
      if (!res.verifiedEmpty) allEmpty = false;
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(STAGING_DELETE_CONCURRENCY, keys.length) }, () => runWorker()),
  );
  return allEmpty;
}

function toSafeCleanupError(error: unknown): string {
  if (error instanceof AppError) return error.publicMessage.slice(0, 160);
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.slice(0, 120);
  }
  return 'Storage cleanup failure';
}

function nextCleanupRetryAt(now: Date, attempts: number, baseMs: number): Date {
  const backoff = Math.min(baseMs * Math.pow(2, Math.max(0, attempts)), 60 * 60_000);
  return new Date(now.getTime() + backoff);
}

/**
 * Ensures expired orders missing CleanupJobs are enqueued idempotently for verified deletion.
 */
export async function enqueueMissedExpiredOrderCleanups(
  deps: CleanupProcessorDeps,
  batchSize = 20,
): Promise<number> {
  const now = (deps.now ?? (() => new Date()))();
  const expiredOrders = await deps.persistence.cleanup.listExpiredOrdersNeedingCleanup(
    now,
    batchSize,
  );
  for (const order of expiredOrders) {
    await deps.persistence.cleanup.enqueueCleanupJobIdempotent({
      shopId: order.shopId,
      orderId: order.id,
      orderPrefix: buildOrderRootPrefix(deps.storage.rootPrefix, order.shopId, order.id),
      runAt: order.expiresAt,
    });
  }
  return expiredOrders.length;
}

/**
 * Atomically claims one due order cleanup job, purges staging + order assets, and verifies emptiness.
 */
export async function processNextDueCleanupJob(deps: CleanupProcessorDeps): Promise<boolean> {
  const getNow = deps.now ?? (() => new Date());
  const now = getNow();
  const leaseMs = deps.leaseMs ?? DEFAULT_LEASE_MS;
  const baseRetryMs = deps.baseRetryMs ?? DEFAULT_BASE_RETRY_MS;
  const claimToken = randomUUID();

  const job = await deps.persistence.cleanup.claimDueCleanupJobAtomically(
    now,
    new Date(now.getTime() + leaseMs),
    claimToken,
  );
  if (!job) return false;

  try {
    const expectedPrefix = buildOrderRootPrefix(deps.storage.rootPrefix, job.shopId, job.orderId);
    if (job.orderPrefix !== expectedPrefix) {
      throw new AppError({
        code: 'FORBIDDEN',
        statusCode: 403,
        message: 'Cleanup job prefix mismatch rejected',
        publicMessage: 'Rejected invalid order cleanup prefix',
      });
    }

    const scoped = await deps.persistence.orders.findOrderByIdScoped(job.shopId, job.orderId);
    const stagingKeys = scoped
      ? scoped.files.map((f) => f.stagingKey).filter((key): key is string => Boolean(key))
      : [];

    if (!(await deleteStagingKeysBounded(deps.storage, stagingKeys))) {
      throw new Error('Temporary staging asset deletion incomplete');
    }

    const prefixDelete = await deps.storage.deleteOrderAssetsByPrefix({
      orderPrefix: job.orderPrefix,
    });
    if (!prefixDelete.verifiedEmpty) {
      throw new Error('Order prefix deletion verification failed');
    }

    await deps.persistence.layouts?.deleteByOrderScoped(job.shopId, job.orderId);
    await deps.persistence.cleanup.markCleanupVerified(job.id, job.orderId, getNow(), claimToken);
    return true;
  } catch (error) {
    const safeMsg = toSafeCleanupError(error);
    deps.logger.warn('Order cleanup retry scheduled', {
      jobId: job.id,
      orderId: job.orderId,
      error: safeMsg,
    });
    await deps.persistence.cleanup.recordCleanupRetry(
      job.id,
      safeMsg,
      nextCleanupRetryAt(getNow(), job.attempts, baseRetryMs),
      claimToken,
    );
    return true;
  }
}

/**
 * Purges staging objects from expired/abandoned upload sessions and marks EXPIRED only when verified empty.
 */
export async function processExpiredUploadSessions(
  deps: CleanupProcessorDeps,
  batchSize = 20,
): Promise<number> {
  const now = (deps.now ?? (() => new Date()))();
  const expired = await deps.persistence.uploads.listExpiredOpenUploadSessions(now, batchSize);
  let cleaned = 0;

  for (const session of expired) {
    try {
      const allEmpty = await deleteStagingKeysBounded(
        deps.storage,
        session.expectedFiles.map((f) => f.stagingKey),
      );
      if (allEmpty) {
        await deps.persistence.uploads.markUploadSessionStatus(
          session.id,
          'EXPIRED',
          (deps.now ?? (() => new Date()))(),
        );
        cleaned += 1;
      }
    } catch (error) {
      deps.logger.warn('Abandoned session cleanup deferred for retry', {
        sessionId: session.id,
        error: toSafeCleanupError(error),
      });
    }
  }

  return cleaned;
}
