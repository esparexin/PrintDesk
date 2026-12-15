import { createValidationError } from './errors.js';
import type { Logger } from './logger.js';
import { connectMongo, disconnectMongo, isMongoReady } from './mongo.js';
import type { OrderFileRecord, OrderRepository } from './persistence/orderInterfaces.js';
import type { OrderStorageAdapter } from './s3.js';

export interface MongoLifecycle {
  connect: typeof connectMongo;
  disconnect: typeof disconnectMongo;
  isReady?: () => boolean;
}

export const defaultMongoLifecycle: MongoLifecycle = {
  connect: connectMongo,
  disconnect: disconnectMongo,
  isReady: isMongoReady,
};

export interface ShutdownControllerOptions {
  service: 'backend' | 'worker';
  logger: Logger;
  registerSignals?: boolean;
  timeoutMs?: number;
  onShutdown: () => Promise<void>;
}

/**
 * Registers idempotent SIGTERM/SIGINT graceful shutdown handling with a bounded timeout.
 */
export function createShutdownHandler(
  options: ShutdownControllerOptions,
): (signal: string) => Promise<void> {
  let shuttingDown = false;
  const timeoutMs = options.timeoutMs ?? 10000;

  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    options.logger.info(`Graceful ${options.service} shutdown started`, { signal });

    const forceTimer = setTimeout(() => {
      options.logger.error(`Graceful ${options.service} shutdown timed out; forcing exit`);
      process.exit(1);
    }, timeoutMs);
    forceTimer.unref();

    try {
      await options.onShutdown();
      options.logger.info(`${options.service} shutdown complete`);
    } finally {
      clearTimeout(forceTimer);
    }
  }

  if (options.registerSignals !== false) {
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
      process.once(signal, () => {
        void shutdown(signal).then(
          () => process.exit(0),
          () => process.exit(1),
        );
      });
    }
  }

  return shutdown;
}

/**
 * Promotes a verified staged object to permanent order storage and records the outcome atomically.
 */
export async function promoteAndRecordVerifiedFile(input: {
  storage: OrderStorageAdapter;
  orders: Pick<OrderRepository, 'updateFileScanOutcome'>;
  file: OrderFileRecord;
  expiresAt: Date;
  scanStatus: 'VALIDATED' | 'CLEAN';
  now: Date;
  expectedClaimToken?: string;
}): Promise<OrderFileRecord | null> {
  if (!input.file.stagingKey || !input.file.eTag) {
    throw createValidationError('Staged file identity metadata is missing');
  }
  const promoted = await input.storage.promoteVerifiedUpload({
    shopId: input.file.shopId,
    orderId: input.file.orderId,
    uploadId: input.file.uploadId,
    assetId: input.file.assetId,
    stagingKey: input.file.stagingKey,
    expectedETag: input.file.eTag,
    ...(input.file.versionId ? { expectedVersionId: input.file.versionId } : {}),
    stage: 'originals',
    scanStatus: input.scanStatus,
    expiresAt: input.expiresAt,
    now: input.now,
  });
  return input.orders.updateFileScanOutcome({
    fileId: input.file.id,
    shopId: input.file.shopId,
    scanStatus: input.scanStatus,
    stage: 'originals',
    storageKey: promoted.key,
    ...(promoted.stagingDeleted ? { stagingKey: null } : {}),
    failureReason: null,
    ...(input.expectedClaimToken ? { expectedClaimToken: input.expectedClaimToken } : {}),
  });
}
