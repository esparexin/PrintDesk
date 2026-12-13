import mongoose from 'mongoose';
import { createServiceUnavailableError } from './errors.js';
import type { Logger } from './logger.js';

export interface MongoConnectionConfig {
  uri: string;
  dbName: string;
  nodeEnv: 'development' | 'test' | 'production';
  maxRetries?: number;
  retryDelayMs?: number;
  logger?: Logger;
}

let activeConnectPromise: Promise<typeof mongoose> | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function getMongoReadyState(): number {
  return mongoose.connection.readyState;
}

export function isMongoReady(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Establishes or reuses the single Mongoose connection pool for the current process.
 */
export async function connectMongo(config: MongoConnectionConfig): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (activeConnectPromise) {
    return activeConnectPromise;
  }

  const maxRetries = Math.max(0, Math.min(config.maxRetries ?? 2, 5));
  const baseDelayMs = config.retryDelayMs ?? 1000;

  activeConnectPromise = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const instance = await mongoose.connect(config.uri, {
          dbName: config.dbName,
          maxPoolSize: 20,
          minPoolSize: 2,
          serverSelectionTimeoutMS: 5000,
          socketTimeoutMS: 45000,
          autoIndex: config.nodeEnv !== 'production',
          ignoreUndefined: true,
        });
        config.logger?.info('MongoDB connection established', {
          dbName: config.dbName,
          readyState: instance.connection.readyState,
        });
        return instance;
      } catch (error) {
        lastError = error;
        config.logger?.warn('MongoDB connection attempt failed', {
          attempt: attempt + 1,
          maxAttempts: maxRetries + 1,
          dbName: config.dbName,
        });
        if (attempt < maxRetries) {
          await sleep(baseDelayMs * (attempt + 1));
        }
      }
    }

    throw createServiceUnavailableError(
      'Unable to connect to MongoDB Atlas',
      'Database service unavailable',
      lastError,
    );
  })();

  try {
    return await activeConnectPromise;
  } finally {
    activeConnectPromise = null;
  }
}

/**
 * Gracefully closes the active Mongoose connection pool.
 */
export async function disconnectMongo(logger?: Logger): Promise<void> {
  if (mongoose.connection.readyState === 0) {
    return;
  }
  await mongoose.disconnect();
  logger?.info('MongoDB connection closed');
}
