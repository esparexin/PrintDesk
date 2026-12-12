import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HealthResponseSchema, type HealthResponse } from '@printdesk/contracts';
import {
  createLogger,
  createShutdownHandler,
  defaultMongoLifecycle,
  loadRootEnv,
  parseWorkerEnv,
  type Logger,
  type MongoLifecycle,
} from '@printdesk/server-core';

export interface RunningWorker {
  logger: Logger;
  shutdown: (signal: string) => Promise<void>;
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
 * Initializes shared server infrastructure for the worker without fake polling loops.
 */
export async function startWorker(
  rawEnv?: NodeJS.ProcessEnv,
  registerSignals = true,
  mongoLifecycle: MongoLifecycle = defaultMongoLifecycle,
): Promise<RunningWorker> {
  if (rawEnv === undefined) {
    loadRootEnv();
  }
  const env = parseWorkerEnv(rawEnv);
  const logger = createLogger('worker', env.logLevel);

  await mongoLifecycle.connect({
    uri: env.mongoUri,
    dbName: env.mongoDbName,
    nodeEnv: env.nodeEnv,
    logger,
  });

  logger.info('Worker infrastructure initialized', {
    concurrency: env.concurrency,
    pollIntervalMs: env.pollIntervalMs,
  });

  const shutdown = createShutdownHandler({
    service: 'worker',
    logger,
    registerSignals,
    onShutdown: async () => {
      await mongoLifecycle.disconnect(logger);
    },
  });

  return { logger, shutdown };
}

const isEntrypoint =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  startWorker().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : 'Worker startup failed';
    process.stderr.write(`${JSON.stringify({ level: 'error', service: 'worker', message })}\n`);
    process.exit(1);
  });
}
