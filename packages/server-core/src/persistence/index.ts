export * from './billingInterfaces.js';
export * from './billingInvoiceRepo.js';
export * from './billingPaymentRepo.js';
export * from './cleanupInterfaces.js';
export * from './cleanupRepo.js';
export * from './layoutInterfaces.js';
export * from './layoutRepo.js';
export * from './legalAgreementInterfaces.js';
export * from './legalAgreementRepo.js';
export * from './models/index.js';
export * from './mongoQueryHelpers.js';
export * from './orderInterfaces.js';
export * from './orderRepo.js';
export * from './ownerSubscriptionRepo.js';
export * from './siteLegalInterfaces.js';
export * from './siteLegalRepo.js';
export * from './subscriptionInterfaces.js';
export * from './subscriptionPlanRepo.js';
export * from './uploadRepo.js';

import { createMongoBillingInvoiceRepository } from './billingInvoiceRepo.js';
import { createMongoBillingPaymentRepository } from './billingPaymentRepo.js';
import { createMongoCleanupJobRepository } from './cleanupRepo.js';
import { createMongoSavedLayoutRepository } from './layoutRepo.js';
import { createMongoLegalAgreementRepository } from './legalAgreementRepo.js';
import { createMongoOrderRepository } from './orderRepo.js';
import { createMongoOwnerSubscriptionRepository } from './ownerSubscriptionRepo.js';
import { createMongoSiteLegalRepository } from './siteLegalRepo.js';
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

export function createMongoBillingPersistence() {
  return {
    payments: createMongoBillingPaymentRepository(),
    invoices: createMongoBillingInvoiceRepository(),
  };
}

export function createMongoSiteLegalPersistence() {
  return {
    settings: createMongoSiteLegalRepository(),
    acceptances: createMongoLegalAgreementRepository(),
  };
}

export type MongoOrderPersistence = ReturnType<typeof createMongoOrderPersistence>;
export type MongoSubscriptionPersistence = ReturnType<typeof createMongoSubscriptionPersistence>;
export type MongoBillingPersistence = ReturnType<typeof createMongoBillingPersistence>;
export type MongoSiteLegalPersistence = ReturnType<typeof createMongoSiteLegalPersistence>;
