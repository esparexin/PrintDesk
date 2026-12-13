export * from './cleanupInterfaces.js';
export * from './cleanupRepo.js';
export * from './layoutInterfaces.js';
export * from './layoutRepo.js';
export * from './models/index.js';
export * from './orderInterfaces.js';
export * from './orderRepo.js';
export * from './ownerSubscriptionRepo.js';
export * from './subscriptionInterfaces.js';
export * from './subscriptionPlanRepo.js';
export * from './uploadRepo.js';

import { createMongoCleanupJobRepository } from './cleanupRepo.js';
import { createMongoSavedLayoutRepository } from './layoutRepo.js';
import { createMongoOrderRepository } from './orderRepo.js';
import { createMongoOwnerSubscriptionRepository } from './ownerSubscriptionRepo.js';
import { createMongoSubscriptionPlanRepository } from './subscriptionPlanRepo.js';
import { createMongoUploadSessionRepository } from './uploadRepo.js';

export function createMongoOrderPersistence() {
  return {
    uploads: createMongoUploadSessionRepository(),
    orders: createMongoOrderRepository(),
    cleanup: createMongoCleanupJobRepository(),
    layouts: createMongoSavedLayoutRepository(),
  };
}

export function createMongoSubscriptionPersistence() {
  return {
    plans: createMongoSubscriptionPlanRepository(),
    subscriptions: createMongoOwnerSubscriptionRepository(),
  };
}

export type MongoOrderPersistence = ReturnType<typeof createMongoOrderPersistence>;
export type MongoSubscriptionPersistence = ReturnType<typeof createMongoSubscriptionPersistence>;
