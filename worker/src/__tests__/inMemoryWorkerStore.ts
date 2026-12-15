import { buildRedactedFilename, REDACTED_CUSTOMER_NAME } from '@printdesk/contracts';
import type {
  CleanupJobRecord,
  MongoOrderPersistence,
  OrderFileRecord,
  OrderRecord,
  UploadSessionRecord,
} from '@printdesk/server-core';

export function createInMemoryWorkerPersistence(nextId: () => string) {
  const sessions: UploadSessionRecord[] = [];
  const orders: OrderRecord[] = [];
  const files: OrderFileRecord[] = [];
  const cleanupJobs: CleanupJobRecord[] = [];

  const uploads: MongoOrderPersistence['uploads'] = {
    async createOrReuseUploadSession() {
      throw new Error('Unused in worker tests');
    },
    async findUploadSessionById() {
      return null;
    },
    async completeUploadSessionAtomically() {
      return null;
    },
    async beginUploadSessionCommit() {
      return null;
    },
    async rollbackUploadSessionCommit() {
      return;
    },
    async finalizeUploadSessionCommit() {
      return null;
    },
    async countActiveUploadSessionsForShop() {
      return 0;
    },
    async listExpiredOpenUploadSessions(now, limit) {
      return sessions
        .filter(
          (s) => (s.status === 'INITIATED' || s.status === 'COMMITTING') && s.expiresAt <= now,
        )
        .slice(0, limit);
    },
    async markUploadSessionStatus(sessionId, status) {
      const s = sessions.find((item) => item.id === sessionId);
      if (!s) return;
      s.status = status;
      if (status === 'EXPIRED') {
        s.customerName = REDACTED_CUSTOMER_NAME;
        s.printInstructions = '';
        s.recoveryTokenCiphertext = null;
        s.expectedFiles = [];
      }
    },
  };

  const ordersRepo: MongoOrderPersistence['orders'] = {
    async allocateOrderNumber() {
      return 'PD-1001';
    },
    async createOrderWithFiles() {
      throw new Error('Unused in worker tests');
    },
    async findOrderByTrackingTokenHash() {
      return null;
    },
    findOrderByUploadSessionId: async () => null,
    async findOrderByIdScoped(shopId, orderId) {
      const order = orders.find((o) => o.id === orderId && o.shopId === shopId);
      return order
        ? { order: { ...order }, files: files.filter((f) => f.orderId === order.id) }
        : null;
    },
    findOrderFileScoped: async () => null,
    listOrdersByShop: async () => ({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    }),
    transitionOrderStatusScoped: async () => null,
    listOrderEventsScoped: async () => [],
    listPendingScanFiles: async (limit) =>
      files.filter((f) => f.scanStatus === 'PENDING_SCAN').slice(0, limit),
    async claimPendingScanFileAtomically(input) {
      const match = files.find(
        (f) =>
          f.scanStatus === 'PENDING_SCAN' &&
          (!f.nextScanRetryAt || f.nextScanRetryAt <= input.now) &&
          (!f.scanLeaseUntil || f.scanLeaseUntil <= input.now),
      );
      if (!match) return null;
      match.scanClaimToken = input.claimToken;
      match.scanLeaseUntil = input.leaseUntil;
      return { ...match };
    },
    async recordFileScanRetry(input) {
      const match = files.find(
        (f) =>
          f.id === input.fileId &&
          f.shopId === input.shopId &&
          f.scanStatus === 'PENDING_SCAN' &&
          f.scanClaimToken === input.claimToken,
      );
      if (!match) return 'CLAIM_LOST';
      match.scanAttempts = (match.scanAttempts ?? 0) + 1;
      match.scanClaimToken = null;
      match.scanLeaseUntil = null;
      match.nextScanRetryAt = input.nextRetryAt;
      match.failureReason = input.failureReason;
      if (match.scanAttempts >= input.maxAttempts) {
        match.scanStatus = 'FAILED';
        match.nextScanRetryAt = null;
        return 'EXHAUSTED';
      }
      return 'RETRY_SCHEDULED';
    },
    async updateFileScanOutcome(input) {
      const match = files.find(
        (f) =>
          f.id === input.fileId &&
          f.shopId === input.shopId &&
          (input.expectedClaimToken === undefined || f.scanClaimToken === input.expectedClaimToken),
      );
      if (!match) return null;
      Object.assign(match, {
        scanStatus: input.scanStatus,
        scanClaimToken: null,
        scanLeaseUntil: null,
        nextScanRetryAt: null,
      });
      if (input.stage !== undefined) match.stage = input.stage;
      if (input.storageKey !== undefined) match.storageKey = input.storageKey;
      if (input.stagingKey !== undefined) match.stagingKey = input.stagingKey;
      if (input.failureReason !== undefined) match.failureReason = input.failureReason;
      return { ...match };
    },
  };

  const cleanup: MongoOrderPersistence['cleanup'] = {
    async listExpiredOrdersNeedingCleanup(now, limit) {
      return orders
        .filter(
          (o) =>
            (o.storageCleanupStatus === 'NONE' || o.storageCleanupStatus === 'FAILED') &&
            o.expiresAt <= now,
        )
        .slice(0, limit);
    },
    async enqueueCleanupJobIdempotent(input) {
      const existing = cleanupJobs.find((j) => j.orderId === input.orderId);
      if (existing) return { ...existing };
      const created: CleanupJobRecord = {
        id: nextId(),
        ...input,
        status: 'PENDING',
        attempts: 0,
        nextRetryAt: input.runAt,
        claimToken: null,
        leaseUntil: null,
        verifiedEmpty: false,
        completedAt: null,
        lastErrorSafe: null,
      };
      cleanupJobs.push(created);
      const order = orders.find((o) => o.id === input.orderId);
      if (order && order.storageCleanupStatus === 'NONE') order.storageCleanupStatus = 'PENDING';
      return { ...created };
    },
    async claimDueCleanupJobs(now, limit) {
      return cleanupJobs
        .filter((j) => (j.status === 'PENDING' || j.status === 'RETRYING') && j.nextRetryAt <= now)
        .slice(0, limit);
    },
    async claimDueCleanupJobAtomically(now, leaseUntil, claimToken) {
      const match = cleanupJobs.find(
        (j) =>
          (j.status === 'PENDING' || j.status === 'RETRYING') &&
          j.nextRetryAt <= now &&
          (!j.leaseUntil || j.leaseUntil <= now),
      );
      if (!match) return null;
      match.claimToken = claimToken;
      match.leaseUntil = leaseUntil;
      return { ...match };
    },
    async recordCleanupRetry(jobId, errorSafe, nextRetryAt, expectedClaimToken) {
      const job = cleanupJobs.find(
        (j) =>
          j.id === jobId &&
          j.status !== 'COMPLETED' &&
          (expectedClaimToken === undefined || j.claimToken === expectedClaimToken),
      );
      if (!job) return false;
      job.attempts += 1;
      Object.assign(job, {
        status: 'RETRYING',
        nextRetryAt,
        claimToken: null,
        leaseUntil: null,
        verifiedEmpty: false,
        lastErrorSafe: errorSafe,
      });
      return true;
    },
    async markCleanupVerified(jobId, orderId, completedAt, expectedClaimToken) {
      const job = cleanupJobs.find(
        (j) =>
          j.id === jobId &&
          (expectedClaimToken === undefined || j.claimToken === expectedClaimToken),
      );
      if (!job) return false;
      Object.assign(job, {
        status: 'COMPLETED',
        claimToken: null,
        leaseUntil: null,
        verifiedEmpty: true,
        completedAt,
        lastErrorSafe: null,
      });
      const order = orders.find((o) => o.id === orderId);
      if (order) {
        Object.assign(order, {
          storageCleanupStatus: 'VERIFIED' as const,
          customerName: REDACTED_CUSTOMER_NAME,
          printInstructions: '',
        });
      }
      for (const f of files.filter((item) => item.orderId === orderId)) {
        f.storageKey = null;
        f.stagingKey = null;
        f.originalFilename = buildRedactedFilename(f.extension);
      }
      for (const sess of sessions.filter((s) => s.orderId === orderId)) {
        sess.customerName = REDACTED_CUSTOMER_NAME;
        sess.printInstructions = '';
        sess.recoveryTokenCiphertext = null;
        sess.expectedFiles = [];
      }
      return true;
    },
  };

  return {
    sessions,
    orders,
    files,
    cleanupJobs,
    persistence: { uploads, orders: ordersRepo, cleanup },
  };
}
