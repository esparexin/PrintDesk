import { formatShopOrderNumber, type OrderStatus } from '@printdesk/contracts';
import {
  createConflictError,
  type CleanupJobRecord,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderRecord,
  type UploadSessionRecord,
} from '@printdesk/server-core';
import { createInMemoryUploadRepo } from './inMemoryUploadRepo.js';

interface InternalOrderEntry {
  order: OrderRecord & { trackingTokenHash: string; uploadSessionId: string | null };
  files: OrderFileRecord[];
}

export interface InMemoryOrderStore {
  sessions: UploadSessionRecord[];
  orders: InternalOrderEntry[];
  cleanupJobs: CleanupJobRecord[];
  counters: Map<string, number>;
  persistence: Pick<MongoOrderPersistence, 'uploads' | 'orders' | 'cleanup'>;
}

export function createInMemoryOrderStore(): InMemoryOrderStore {
  let seq = 1;
  const nextId = () => (seq++).toString(16).padStart(24, '0');
  const sessions: UploadSessionRecord[] = [];
  const orders: InternalOrderEntry[] = [];
  const cleanupJobs: CleanupJobRecord[] = [];
  const counters = new Map<string, number>();

  const uploads = createInMemoryUploadRepo(sessions, nextId);

  const ordersRepo: MongoOrderPersistence['orders'] = {
    async allocateOrderNumber(shopId) {
      const next = (counters.get(shopId) ?? 0) + 1;
      counters.set(shopId, next);
      return formatShopOrderNumber(next);
    },

    async createOrderWithFiles(input) {
      if (
        input.uploadSessionId &&
        orders.some(
          (entry) =>
            entry.order.shopId === input.shopId &&
            entry.order.uploadSessionId === input.uploadSessionId,
        )
      ) {
        throw createConflictError('Duplicate order submission');
      }
      const orderId = nextId();
      const order: OrderRecord & { trackingTokenHash: string; uploadSessionId: string | null } = {
        ...input,
        id: orderId,
        uploadSessionId: input.uploadSessionId ?? null,
        status: 'RECEIVED',
        storageCleanupStatus: 'NONE',
        createdAt: input.uploadCompletedAt,
      };
      const files: OrderFileRecord[] = input.files.map((file) => ({
        ...file,
        id: nextId(),
        shopId: input.shopId,
        orderId,
        stage: null,
        storageKey: null,
        scanStatus: 'PENDING_SCAN',
        failureReason: null,
        createdAt: input.uploadCompletedAt,
      }));
      orders.push({ order, files });
      return { order: { ...order }, files: files.map((f) => ({ ...f })) };
    },

    async findOrderByTrackingTokenHash(trackingTokenHash) {
      const entry = orders.find((item) => item.order.trackingTokenHash === trackingTokenHash);
      if (!entry) return null;
      return {
        shopId: entry.order.shopId,
        orderNumber: entry.order.orderNumber,
        status: entry.order.status,
        filesCount: entry.files.length,
        files: entry.files.map((f) => ({
          id: f.id,
          originalFilename: f.originalFilename,
          extension: f.extension,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          scanStatus: f.scanStatus,
          failureReason: f.failureReason,
        })),
        submittedAt: entry.order.createdAt,
        expiresAt: entry.order.expiresAt,
      };
    },

    async findOrderByUploadSessionId(shopId, uploadSessionId) {
      const entry = orders.find(
        (item) => item.order.shopId === shopId && item.order.uploadSessionId === uploadSessionId,
      );
      return entry ? { order: { ...entry.order }, files: entry.files } : null;
    },

    async findOrderByIdScoped(shopId, orderId) {
      const entry = orders.find(
        (item) => item.order.shopId === shopId && item.order.id === orderId,
      );
      return entry ? { order: { ...entry.order }, files: entry.files } : null;
    },

    async findOrderFileScoped(shopId, orderId, fileId) {
      const entry = orders.find(
        (item) => item.order.shopId === shopId && item.order.id === orderId,
      );
      return entry?.files.find((f) => f.id === fileId) ?? null;
    },

    async listOrdersByShop() {
      return { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } };
    },

    async transitionOrderStatusScoped({ shopId, orderId, toStatus }) {
      const entry = orders.find(
        (item) => item.order.shopId === shopId && item.order.id === orderId,
      );
      if (!entry) return null;
      entry.order.status = toStatus as OrderStatus;
      return { ...entry.order };
    },

    async listOrderEventsScoped() {
      return [];
    },
    async listPendingScanFiles() {
      return [];
    },
    async claimPendingScanFileAtomically() {
      return null;
    },
    async recordFileScanRetry() {
      return 'CLAIM_LOST' as const;
    },
    async updateFileScanOutcome() {
      return null;
    },
  };

  const cleanup: MongoOrderPersistence['cleanup'] = {
    async listExpiredOrdersNeedingCleanup() {
      return [];
    },
    async enqueueCleanupJobIdempotent(input) {
      const existing = cleanupJobs.find((job) => job.orderId === input.orderId);
      if (existing) return existing;
      const created: CleanupJobRecord = {
        id: nextId(),
        shopId: input.shopId,
        orderId: input.orderId,
        orderPrefix: input.orderPrefix,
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
    async claimDueCleanupJobs() {
      return [];
    },
    async claimDueCleanupJobAtomically() {
      return null;
    },
    async recordCleanupRetry() {
      return false;
    },
    async markCleanupVerified() {
      return false;
    },
  };

  return {
    sessions,
    orders,
    cleanupJobs,
    counters,
    persistence: { uploads, orders: ordersRepo, cleanup },
  };
}
