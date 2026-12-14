import type { Logger, MongoOrderPersistence, OrderStorageAdapter } from '@printdesk/server-core';
import {
  enqueueMissedExpiredOrderCleanups,
  processExpiredUploadSessions,
  processNextDueCleanupJob,
} from './cleanupProcessor.js';
import { processNextPendingScanFile } from './scanProcessor.js';
import type { MalwareScanner } from './scanner.js';

export interface WorkerSweepDeps {
  persistence: Pick<MongoOrderPersistence, 'uploads' | 'orders' | 'cleanup'> &
    Partial<Pick<MongoOrderPersistence, 'layouts'>>;
  storage: OrderStorageAdapter;
  scanner: MalwareScanner;
  logger: Logger;
  concurrency: number;
  pollIntervalMs: number;
  batchSize?: number | undefined;
  scanEnabled?: boolean | undefined;
  now?: (() => Date) | undefined;
}

export interface SweepSummary {
  scansProcessed: number;
  cleanupsProcessed: number;
  abandonedSessionsCleaned: number;
}

async function runBoundedQueue(concurrency: number, step: () => Promise<boolean>): Promise<number> {
  let processed = 0;
  const workerCount = Math.max(1, concurrency);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (await step()) {
        processed += 1;
      }
    }),
  );
  return processed;
}

/**
 * Executes one bounded, non-overlapping scan and verified expiry/cleanup sweep.
 */
export async function runWorkerSweep(deps: WorkerSweepDeps): Promise<SweepSummary> {
  const batchSize = deps.batchSize ?? Math.max(10, deps.concurrency * 5);

  await enqueueMissedExpiredOrderCleanups(
    { persistence: deps.persistence, storage: deps.storage, logger: deps.logger, now: deps.now },
    batchSize,
  );

  const cleanupsProcessed = await runBoundedQueue(deps.concurrency, () =>
    processNextDueCleanupJob({
      persistence: deps.persistence,
      storage: deps.storage,
      logger: deps.logger,
      now: deps.now,
    }),
  );

  const abandonedSessionsCleaned = await processExpiredUploadSessions(
    { persistence: deps.persistence, storage: deps.storage, logger: deps.logger, now: deps.now },
    batchSize,
  );

  const scansProcessed = deps.scanEnabled
    ? await runBoundedQueue(deps.concurrency, () =>
        processNextPendingScanFile({
          persistence: deps.persistence,
          storage: deps.storage,
          scanner: deps.scanner,
          logger: deps.logger,
          now: deps.now,
        }),
      )
    : 0;

  return { scansProcessed, cleanupsProcessed, abandonedSessionsCleaned };
}

/**
 * Runs sequential non-overlapping sweeps and waits cleanly for in-flight jobs during shutdown.
 */
export function startWorkerLoop(deps: WorkerSweepDeps): { stop: () => Promise<void> } {
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  let activeSweep: Promise<void> | null = null;

  const scheduleNext = () => {
    if (stopped) return;
    timer = setTimeout(() => {
      timer = null;
      if (stopped) return;
      activeSweep = runWorkerSweep(deps)
        .then(() => undefined)
        .catch((err: unknown) => {
          deps.logger.error('Worker sweep iteration failed', { error: err });
        })
        .finally(() => {
          activeSweep = null;
          scheduleNext();
        });
    }, deps.pollIntervalMs);
    timer.unref();
  };

  scheduleNext();

  return {
    async stop() {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (activeSweep) {
        await activeSweep;
      }
    },
  };
}
