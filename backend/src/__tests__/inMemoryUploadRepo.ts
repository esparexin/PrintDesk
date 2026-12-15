import { buildRedactedFilename, REDACTED_CUSTOMER_NAME } from '@printdesk/contracts';
import {
  createConflictError,
  type CleanupJobRecord,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderRecord,
  type UploadSessionRecord,
} from '@printdesk/server-core';

export interface InMemoryOrderEntry {
  order: OrderRecord & {
    trackingTokenHash: string;
    uploadSessionId: string | null;
    updatedAt: Date;
  };
  files: Array<OrderFileRecord & { updatedAt?: Date }>;
}

export function createInMemoryCleanupRepo(
  orders: InMemoryOrderEntry[],
  cleanupJobs: CleanupJobRecord[],
  nextId: () => string,
): MongoOrderPersistence['cleanup'] {
  return {
    listExpiredOrdersNeedingCleanup: async () => [],
    async enqueueCleanupJobIdempotent(input) {
      const existing = cleanupJobs.find((job) => job.orderId === input.orderId);
      if (existing) {
        if (existing.status === 'PENDING' && input.runAt < existing.nextRetryAt) {
          existing.nextRetryAt = input.runAt;
        }
        return existing;
      }
      const created: CleanupJobRecord = {
        id: nextId(),
        ...input,
        status: 'PENDING',
        attempts: 0,
        nextRetryAt: input.runAt,
        verifiedEmpty: false,
        completedAt: null,
        lastErrorSafe: null,
      };
      cleanupJobs.push(created);
      return created;
    },
    claimDueCleanupJobs: async () => [],
    claimDueCleanupJobAtomically: async () => null,
    recordCleanupRetry: async () => false,
    async markCleanupVerified(jobId, orderId, completedAt) {
      const job = cleanupJobs.find((j) => j.id === jobId && j.orderId === orderId);
      if (!job) return false;
      Object.assign(job, { status: 'COMPLETED' as const, verifiedEmpty: true, completedAt });
      const entry = orders.find((item) => item.order.id === orderId);
      if (entry) {
        entry.order.storageCleanupStatus = 'VERIFIED';
        entry.order.customerName = REDACTED_CUSTOMER_NAME;
        entry.order.printInstructions = '';
        for (const f of entry.files) {
          f.storageKey = null;
          f.stagingKey = null;
          f.originalFilename = buildRedactedFilename(f.extension);
        }
      }
      return true;
    },
  };
}

export function createInMemoryUploadRepo(
  sessions: UploadSessionRecord[],
  nextId: () => string,
): MongoOrderPersistence['uploads'] {
  const findOpen = (shopId: string, sessionId: string, now: Date) =>
    sessions.find(
      (s) =>
        s.id === sessionId && s.shopId === shopId && s.status === 'INITIATED' && s.expiresAt > now,
    );

  return {
    async createOrReuseUploadSession(input) {
      const existing = sessions.find(
        (s) => s.shopId === input.shopId && s.idempotencyKey === input.idempotencyKey,
      );
      if (existing) {
        if (existing.requestFingerprint !== input.requestFingerprint) {
          throw createConflictError('Idempotency key was reused with different upload metadata');
        }
        return { session: { ...existing }, reused: true };
      }
      const created: UploadSessionRecord = {
        id: nextId(),
        status: 'INITIATED',
        orderId: null,
        commitIdempotencyKey: null,
        recoveryTokenCiphertext: null,
        completedAt: null,
        createdAt: input.now ?? new Date(),
        ...input,
        downloadAuthorized: Boolean(input.downloadAuthorized),
      };
      sessions.push(created);
      return { session: { ...created }, reused: false };
    },

    async findUploadSessionById(shopId, sessionId) {
      const found = sessions.find((s) => s.id === sessionId && s.shopId === shopId);
      return found ? { ...found } : null;
    },

    async completeUploadSessionAtomically(shopId, sessionId, orderId, now) {
      const found = findOpen(shopId, sessionId, now);
      if (!found) return null;
      Object.assign(found, { status: 'COMPLETED', orderId, completedAt: now });
      return { ...found };
    },

    async beginUploadSessionCommit(shopId, sessionId, key, now, recoveryCiphertext) {
      const found = findOpen(shopId, sessionId, now);
      if (!found) return null;
      found.status = 'COMMITTING';
      found.commitIdempotencyKey = key;
      if (recoveryCiphertext !== undefined) found.recoveryTokenCiphertext = recoveryCiphertext;
      return { ...found };
    },

    async rollbackUploadSessionCommit(shopId, sessionId) {
      const found = sessions.find(
        (s) => s.id === sessionId && s.shopId === shopId && s.status === 'COMMITTING',
      );
      if (!found) return;
      found.status = 'INITIATED';
      found.commitIdempotencyKey = null;
    },

    async finalizeUploadSessionCommit(shopId, sessionId, orderId, recoveryCiphertext, now) {
      const found = sessions.find(
        (s) => s.id === sessionId && s.shopId === shopId && s.status === 'COMMITTING',
      );
      if (!found) return null;
      Object.assign(found, {
        status: 'COMPLETED',
        orderId,
        recoveryTokenCiphertext: recoveryCiphertext,
        completedAt: now,
      });
      return { ...found };
    },

    async countActiveUploadSessionsForShop(shopId, now) {
      return sessions.filter(
        (s) =>
          s.shopId === shopId &&
          (s.status === 'INITIATED' || s.status === 'COMMITTING') &&
          s.expiresAt > now,
      ).length;
    },

    async listExpiredOpenUploadSessions(now, limit) {
      return sessions.filter((s) => s.status === 'INITIATED' && s.expiresAt <= now).slice(0, limit);
    },

    async markUploadSessionStatus(sessionId, status) {
      const found = sessions.find((s) => s.id === sessionId);
      if (!found) return;
      found.status = status;
      if (status === 'EXPIRED') {
        Object.assign(found, {
          customerName: REDACTED_CUSTOMER_NAME,
          printInstructions: '',
          recoveryTokenCiphertext: null,
          expectedFiles: [],
        });
      }
    },
  };
}
