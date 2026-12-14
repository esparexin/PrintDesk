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

type StoredOrderRecord = OrderRecord & {
  trackingTokenHash: string;
  uploadSessionId: string | null;
  updatedAt: Date;
};

interface InternalOrderEntry {
  order: StoredOrderRecord;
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

  const findScoped = (shopId: string, orderId: string) =>
    orders.find((item) => item.order.shopId === shopId && item.order.id === orderId);

  const ordersRepo: MongoOrderPersistence['orders'] = {
    allocateOrderNumber: async (shopId) => {
      const next = (counters.get(shopId) ?? 0) + 1;
      counters.set(shopId, next);
      return formatShopOrderNumber(next);
    },

    async createOrderWithFiles(input) {
      const dup =
        input.uploadSessionId &&
        orders.some(
          (e) =>
            e.order.shopId === input.shopId && e.order.uploadSessionId === input.uploadSessionId,
        );
      if (dup) throw createConflictError('Duplicate order submission');
      const orderId = nextId();
      const order: StoredOrderRecord = {
        ...input,
        id: orderId,
        uploadSessionId: input.uploadSessionId ?? null,
        downloadAuthorized: Boolean(input.downloadAuthorized),
        downloadConsentUpdatedAt: input.downloadAuthorized ? input.uploadCompletedAt : null,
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
        downloadAuthorized: entry.order.downloadAuthorized,
        downloadConsentUpdatedAt: entry.order.downloadConsentUpdatedAt,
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

    findOrderByUploadSessionId: async (shopId, usid) => {
      const e = orders.find((x) => x.order.shopId === shopId && x.order.uploadSessionId === usid);
      return e ? { order: { ...e.order }, files: e.files } : null;
    },
    findOrderByIdScoped: async (shopId, orderId) => {
      const e = findScoped(shopId, orderId);
      return e ? { order: { ...e.order }, files: e.files } : null;
    },
    findOrderFileScoped: async (shopId, orderId, fileId) =>
      findScoped(shopId, orderId)?.files.find((f) => f.id === fileId) ?? null,

    async listOrdersByShop(shopId, query) {
      const needle = query.q?.trim().toLowerCase() ?? '';
      const nowMs = (query.now ?? new Date()).getTime();
      const filtered = orders
        .filter((e) => {
          if (e.order.shopId !== shopId) return false;
          if (query.status && e.order.status !== query.status) return false;
          if (query.expired === 'only' && e.order.expiresAt.getTime() > nowMs) return false;
          if (query.expired === 'exclude' && e.order.expiresAt.getTime() <= nowMs) return false;
          if (!needle) return true;
          return (
            e.order.orderNumber.toLowerCase().includes(needle) ||
            e.order.customerName.toLowerCase().includes(needle)
          );
        })
        .sort((a, b) => b.order.createdAt.getTime() - a.order.createdAt.getTime());
      const paged = filtered.slice((query.page - 1) * query.limit, query.page * query.limit);
      return {
        items: paged.map((entry) => ({ ...entry.order, filesCount: entry.files.length })),
        pagination: createPaginationMeta(query.page, query.limit, filtered.length),
      };
    },

    async transitionOrderStatusScoped({ shopId, orderId, toStatus, allowedFromStatuses }) {
      const entry = findScoped(shopId, orderId);
      if (!entry) return null;
      if (allowedFromStatuses && !allowedFromStatuses.includes(entry.order.status)) return null;
      entry.order.status = toStatus as OrderStatus;
      entry.order.updatedAt = new Date();
      return { ...entry.order };
    },

    async updateOrderDownloadConsentByTrackingTokenHash(hash, authorized, now) {
      const entry = orders.find(
        (item) => item.order.trackingTokenHash === hash && item.order.expiresAt > now,
      );
      if (!entry) return null;
      entry.order.downloadAuthorized = authorized;
      entry.order.downloadConsentUpdatedAt = now;
      entry.order.updatedAt = now;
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
        Object.assign(match, { ...input, updatedAt: new Date() });
        return { ...match };
      }
      return null;
    },
    countUnexpiredActiveOrdersByShop: async (shopId, now) =>
      orders.filter(
        (e) =>
          e.order.shopId === shopId && e.order.expiresAt > now && e.order.status !== 'COLLECTED',
      ).length,
    listOrdersNeedingCleanupByShop: async (shopId) =>
      orders
        .filter((e) => e.order.shopId === shopId && e.order.storageCleanupStatus !== 'VERIFIED')
        .map((e) => ({ id: e.order.id })),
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
