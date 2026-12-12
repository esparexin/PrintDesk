import type { Logger } from './logger.js';
import { connectMongo, disconnectMongo } from './mongo.js';

export interface MongoLifecycle {
  connect: typeof connectMongo;
  disconnect: typeof disconnectMongo;
}

export const defaultMongoLifecycle: MongoLifecycle = {
  connect: connectMongo,
  disconnect: disconnectMongo,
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
