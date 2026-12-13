import {
  buildOrderAssetKey,
  buildTemporaryUploadKey,
  createConflictError,
  createForbiddenError,
  type OrderFileRecord,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import type { MalwareScanner, MalwareScanVerdict } from '../scanner.js';
import { createInMemoryWorkerPersistence } from './inMemoryWorkerStore.js';

export interface MockS3Entry {
  eTag: string;
  versionId: string | null;
  size: number;
}

export function createWorkerTestHarness(options?: {
  scannerFn?: (key: string) => Promise<MalwareScanVerdict>;
  initialTimeMs?: number;
}) {
  let nowMs = options?.initialTimeMs ?? Date.UTC(2026, 11, 12, 10, 0, 0);
  let seq = 1;
  const nextId = () => (seq++).toString(16).padStart(24, '0');
  const rootPrefix = 'printdesk/development';
  const s3Objects = new Map<string, MockS3Entry>();
  const store = createInMemoryWorkerPersistence(nextId);
  const logs: Array<{ level: string; msg: string; meta?: unknown }> = [];

  let failPrefixDelete = false;
  let partialDeleteKey: string | null = null;

  const logger = {
    debug: () => undefined,
    info: (msg: string, meta?: unknown) => logs.push({ level: 'info', msg, meta }),
    warn: (msg: string, meta?: unknown) => logs.push({ level: 'warn', msg, meta }),
    error: (msg: string, meta?: unknown) => logs.push({ level: 'error', msg, meta }),
  };

  const storage: OrderStorageAdapter = {
    rootPrefix,
    async createPresignedUpload() {
      throw new Error('Unused in worker tests');
    },
    async promoteVerifiedUpload(input) {
      if ((input.now ?? new Date(nowMs)) >= input.expiresAt) {
        throw createForbiddenError('Order expired');
      }
      const sourceKey =
        input.stagingKey ??
        buildTemporaryUploadKey(rootPrefix, input.shopId, input.orderId, input.uploadId);
      const existing = s3Objects.get(sourceKey);
      if (
        !existing ||
        existing.eTag !== input.expectedETag ||
        (input.expectedVersionId && existing.versionId !== input.expectedVersionId)
      ) {
        throw createConflictError('Scanned staging object changed before promotion');
      }
      const destKey = buildOrderAssetKey(
        rootPrefix,
        input.shopId,
        input.orderId,
        'originals',
        input.assetId,
      );
      s3Objects.set(destKey, { eTag: existing.eTag, versionId: 'v-prom', size: existing.size });
      s3Objects.delete(sourceKey);
      return { key: destKey, stagingDeleted: !s3Objects.has(sourceKey) };
    },
    async openAuthenticatedAssetStream() {
      throw new Error('Unused in worker tests');
    },
    async headOrderAsset({ key }) {
      const entry = s3Objects.get(key);
      if (!entry) return { exists: false, size: null, eTag: null, versionId: null };
      return { exists: true, size: entry.size, eTag: entry.eTag, versionId: entry.versionId };
    },
    async readStagingHeaderBytes() {
      return new Uint8Array();
    },
    async readStagingByteRange() {
      return new Uint8Array();
    },
    async deleteOrderAsset({ key }) {
      if (key.includes('/branding/')) throw createForbiddenError('Branding protected');
      if (partialDeleteKey === key) return { deletedCount: 0, verifiedEmpty: false };
      const existed = s3Objects.delete(key);
      return { deletedCount: existed ? 1 : 0, verifiedEmpty: !s3Objects.has(key) };
    },
    async deleteOrderAssetsByPrefix({ orderPrefix }) {
      if (orderPrefix.includes('/branding/')) throw createForbiddenError('Branding protected');
      if (failPrefixDelete) return { deletedCount: 0, verifiedEmpty: false };
      let deletedCount = 0;
      const prefixWithSlash = orderPrefix.endsWith('/') ? orderPrefix : `${orderPrefix}/`;
      for (const key of Array.from(s3Objects.keys())) {
        if (key.startsWith(prefixWithSlash)) {
          s3Objects.delete(key);
          deletedCount += 1;
        }
      }
      return { deletedCount, verifiedEmpty: true };
    },
  };

  const scanner: MalwareScanner = {
    providerName: 'mock-scanner',
    scanStagedObject: (input) =>
      options?.scannerFn
        ? options.scannerFn(input.stagingKey)
        : Promise.resolve({ status: 'CLEAN' }),
  };

  function seedOrderWithFile(spec: {
    shopId?: string;
    orderId?: string;
    expiresInMs?: number;
    eTag?: string;
    versionId?: string | null;
    putInS3?: boolean;
    filename?: string;
  }) {
    const shopId = spec.shopId ?? 'shop_1';
    const orderId = spec.orderId ?? `ord_${nextId()}`;
    const createdAt = new Date(nowMs);
    const expiresAt = new Date(nowMs + (spec.expiresInMs ?? 24 * 3600_000));
    if (!store.orders.some((o) => o.id === orderId)) {
      store.orders.push({
        id: orderId,
        shopId,
        orderNumber: 'PD-1001',
        customerName: 'Kalyan',
        printInstructions: '',
        status: 'RECEIVED',
        retentionHours: 24,
        uploadCompletedAt: createdAt,
        expiresAt,
        storageCleanupStatus: 'NONE',
        createdAt,
      });
    }
    const uploadId = `up_${nextId()}`;
    const assetId = `as_${nextId()}`;
    const stagingKey = buildTemporaryUploadKey(rootPrefix, shopId, `stg_${orderId}`, uploadId);
    const eTag = spec.eTag ?? `etag-${assetId}`;
    const versionId = spec.versionId === undefined ? `ver-${assetId}` : spec.versionId;
    if (spec.putInS3 !== false) s3Objects.set(stagingKey, { eTag, versionId, size: 2048 });
    const file: OrderFileRecord = {
      id: `file_${nextId()}`,
      shopId,
      orderId,
      assetId,
      uploadId,
      originalFilename: spec.filename ?? 'photo.jpg',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2048,
      stage: null,
      storageKey: null,
      stagingKey,
      eTag,
      versionId,
      scanStatus: 'PENDING_SCAN',
      scanAttempts: 0,
      failureReason: null,
      createdAt,
    };
    store.files.push(file);
    return { shopId, orderId, file, stagingKey };
  }

  return {
    rootPrefix,
    s3Objects,
    ...store,
    logs,
    logger,
    storage,
    scanner,
    getNow: () => new Date(nowMs),
    advanceMs: (ms: number) => {
      nowMs += ms;
    },
    setFailPrefixDelete: (val: boolean) => {
      failPrefixDelete = val;
    },
    setPartialStagingDeleteKey: (key: string | null) => {
      partialDeleteKey = key;
    },
    seedOrderWithFile,
  };
}
