import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HealthResponseSchema, type HealthResponse } from '@printdesk/contracts';
import {
  createGuardDutyS3Inspector,
  createLogger,
  createMongoOrderPersistence,
  createS3StorageAdapter,
  createShutdownHandler,
  defaultMongoLifecycle,
  loadRootEnv,
  parseOptionalS3Env,
  parseS3Env,
  parseWorkerEnv,
  type Logger,
  type MongoLifecycle,
  type MongoOrderPersistence,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import { startWorkerLoop, type SweepSummary, runWorkerSweep } from './runner.js';
import {
  createGuardDutyMalwareScanner,
  createUnconfiguredMalwareScanner,
  type MalwareScanner,
} from './scanner.js';

export * from './cleanupProcessor.js';
export * from './runner.js';
export * from './scanProcessor.js';
export * from './scanner.js';

export interface RunningWorker {
  logger: Logger;
  shutdown: (signal: string) => Promise<void>;
  runOnce: () => Promise<SweepSummary>;
}

export interface WorkerStartupDeps {
  mongoLifecycle?: MongoLifecycle;
  persistence?: Pick<MongoOrderPersistence, 'uploads' | 'orders' | 'cleanup'> &
    Partial<Pick<MongoOrderPersistence, 'layouts'>>;
  storage?: OrderStorageAdapter | null;
  scanner?: MalwareScanner;
  startLoop?: boolean;
}

/**
 * Builds the validated runtime status for the background worker service.
 */
export function getWorkerStatus(): HealthResponse {
  return HealthResponseSchema.parse({
    status: 'ok',
    service: 'worker',
    timestamp: new Date().toISOString(),
  });
}

/**
 * Initializes shared server infrastructure and provider-independent scanning/cleanup loops.
 */
export async function startWorker(
  rawEnv?: NodeJS.ProcessEnv,
  registerSignals = true,
  depsOrMongo: WorkerStartupDeps | MongoLifecycle = defaultMongoLifecycle,
): Promise<RunningWorker> {
  if (rawEnv === undefined) {
    loadRootEnv();
  }
  const env = parseWorkerEnv(rawEnv);
  const logger = createLogger('worker', env.logLevel);
  const resolved: WorkerStartupDeps =
    'connect' in depsOrMongo ? { mongoLifecycle: depsOrMongo } : depsOrMongo;
  const mongoLifecycle = resolved.mongoLifecycle ?? defaultMongoLifecycle;

  await mongoLifecycle.connect({
    uri: env.mongoUri,
    dbName: env.mongoDbName,
    nodeEnv: env.nodeEnv,
    logger,
  });

  const s3Env = resolved.storage === undefined ? parseOptionalS3Env(rawEnv) : null;
  const storage =
    resolved.storage !== undefined
      ? resolved.storage
      : s3Env
        ? createS3StorageAdapter(s3Env)
        : null;
  const scanner =
    resolved.scanner ??
    (env.malwareScannerProvider === 'guardduty_s3'
      ? createGuardDutyMalwareScanner(createGuardDutyS3Inspector(s3Env ?? parseS3Env(rawEnv)))
      : createUnconfiguredMalwareScanner());
  const persistence = resolved.persistence ?? createMongoOrderPersistence();

  const scanEnabled = env.customerUploadsEnabled && scanner.providerName !== 'unconfigured';
  logger.info('Worker infrastructure initialized', {
    concurrency: env.concurrency,
    pollIntervalMs: env.pollIntervalMs,
    storageConfigured: Boolean(storage),
    scannerProvider: scanner.providerName,
    scanEnabled,
  });

  const sweepDeps = storage
    ? {
        persistence,
        storage,
        scanner,
        logger,
        concurrency: env.concurrency,
        pollIntervalMs: env.pollIntervalMs,
        scanEnabled,
      }
    : null;

  const loop = sweepDeps && resolved.startLoop ? startWorkerLoop(sweepDeps) : null;

  const shutdown = createShutdownHandler({
    service: 'worker',
    logger,
    registerSignals,
    onShutdown: async () => {
      if (loop) await loop.stop();
      await mongoLifecycle.disconnect(logger);
    },
  });

  return {
    logger,
    shutdown,
    runOnce: async () =>
      sweepDeps
        ? runWorkerSweep(sweepDeps)
        : { scansProcessed: 0, cleanupsProcessed: 0, abandonedSessionsCleaned: 0 },
  };
}

const isEntrypoint =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  startWorker(undefined, true, { startLoop: true }).catch((err: unknown) => {
    const message = err instanceof Error ? err.message : 'Worker startup failed';
    process.stderr.write(`${JSON.stringify({ level: 'error', service: 'worker', message })}\n`);
    process.exit(1);
  });
}
