export * from './cleanupInterfaces.js';
export * from './cleanupRepo.js';
export * from './layoutInterfaces.js';
export * from './layoutRepo.js';
export * from './models/index.js';
export * from './orderInterfaces.js';
export * from './orderRepo.js';
export * from './uploadRepo.js';

import { createMongoCleanupJobRepository } from './cleanupRepo.js';
import { createMongoSavedLayoutRepository } from './layoutRepo.js';
import { createMongoOrderRepository } from './orderRepo.js';
import { createMongoUploadSessionRepository } from './uploadRepo.js';

export function createMongoOrderPersistence() {
  return {
    uploads: createMongoUploadSessionRepository(),
    orders: createMongoOrderRepository(),
    cleanup: createMongoCleanupJobRepository(),
    layouts: createMongoSavedLayoutRepository(),
  };
}

export type MongoOrderPersistence = ReturnType<typeof createMongoOrderPersistence>;
