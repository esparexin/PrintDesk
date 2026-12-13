import {
  createPaginationMeta,
  formatShopOrderNumber,
  type OrderStatus,
} from '@printdesk/contracts';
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
  order: OrderRecord & {
    trackingTokenHash: string;
    uploadSessionId: string | null;
    updatedAt: Date;
  };
  files: Array<OrderFileRecord & { updatedAt?: Date }>;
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
      const order: OrderRecord & {
        trackingTokenHash: string;
        uploadSessionId: string | null;
        updatedAt: Date;
      } = {
        ...input,
        id: orderId,
        uploadSessionId: input.uploadSessionId ?? null,
        status: 'RECEIVED',
        storageCleanupStatus: 'NONE',
        createdAt: input.uploadCompletedAt,
        updatedAt: input.uploadCompletedAt,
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

    async listOrdersByShop(shopId, query) {
      const needle = query.q?.trim().toLowerCase() ?? '';
      const filtered = orders
        .filter((entry) => {
          if (entry.order.shopId !== shopId) return false;
          if (query.status && entry.order.status !== query.status) return false;
          if (!needle) return true;
          return (
            entry.order.orderNumber.toLowerCase().includes(needle) ||
            entry.order.customerName.toLowerCase().includes(needle)
          );
        })
        .sort((a, b) => b.order.createdAt.getTime() - a.order.createdAt.getTime());
      const total = filtered.length;
      const offset = (query.page - 1) * query.limit;
      const paged = filtered.slice(offset, offset + query.limit);
      return {
        items: paged.map((entry) => ({ ...entry.order, filesCount: entry.files.length })),
        pagination: createPaginationMeta(query.page, query.limit, total),
      };
    },

    async transitionOrderStatusScoped({ shopId, orderId, toStatus, allowedFromStatuses }) {
      const entry = orders.find(
        (item) => item.order.shopId === shopId && item.order.id === orderId,
      );
      if (!entry) return null;
      if (allowedFromStatuses && !allowedFromStatuses.includes(entry.order.status)) return null;
      entry.order.status = toStatus as OrderStatus;
      entry.order.updatedAt = new Date();
      return { ...entry.order };
    },

    async listUpdatedOrdersSince(shopId, since, limit) {
      return orders
        .filter((entry) => entry.order.shopId === shopId && entry.order.updatedAt > since)
        .sort((a, b) => a.order.updatedAt.getTime() - b.order.updatedAt.getTime())
        .slice(0, limit)
        .map((entry) => ({ ...entry.order, filesCount: entry.files.length }));
    },

    async listUpdatedOrderFilesSince(shopId, since, limit) {
      const matched: Array<OrderFileRecord & { updatedAt?: Date }> = [];
      for (const entry of orders) {
        if (entry.order.shopId !== shopId) continue;
        for (const f of entry.files) {
          if ((f.updatedAt ?? f.createdAt) > since) matched.push(f);
        }
      }
      return matched
        .sort(
          (a, b) => (a.updatedAt ?? a.createdAt).getTime() - (b.updatedAt ?? b.createdAt).getTime(),
        )
        .slice(0, limit);
    },

    listOrderEventsScoped: async () => [],
    listPendingScanFiles: async () => [],
    claimPendingScanFileAtomically: async () => null,
    recordFileScanRetry: async () => 'CLAIM_LOST' as const,
    async updateFileScanOutcome(input) {
      for (const entry of orders) {
        if (entry.order.shopId !== input.shopId) continue;
        const match = entry.files.find((f) => f.id === input.fileId);
        if (!match) continue;
        Object.assign(match, {
          scanStatus: input.scanStatus,
          ...(input.stage !== undefined ? { stage: input.stage } : {}),
          ...(input.storageKey !== undefined ? { storageKey: input.storageKey } : {}),
          ...(input.stagingKey !== undefined ? { stagingKey: input.stagingKey } : {}),
          ...(input.failureReason !== undefined ? { failureReason: input.failureReason } : {}),
          updatedAt: new Date(),
        });
        return { ...match };
      }
      return null;
    },
  };

  const cleanup: MongoOrderPersistence['cleanup'] = {
    listExpiredOrdersNeedingCleanup: async () => [],
    async enqueueCleanupJobIdempotent(input) {
      const existing = cleanupJobs.find((job) => job.orderId === input.orderId);
      if (existing) return existing;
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
    markCleanupVerified: async () => false,
  };

  return {
    sessions,
    orders,
    cleanupJobs,
    counters,
    persistence: { uploads, orders: ordersRepo, cleanup },
  };
}
