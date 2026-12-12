import {
  buildOrderAssetKey,
  buildTemporaryUploadKey,
  createNotFoundError,
  createServiceUnavailableError,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import { createApp } from '../app.js';
import type { OrderRateLimitOptions } from '../routes/order.routes.js';
import { createOrderService } from '../services/order.service.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryOrderStore } from './inMemoryOrderRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';
export { invokeApp } from './httpHelper.js';

export interface MockStoredObject {
  contentLength: number;
  header: Uint8Array;
  eTag: string;
  versionId: string;
}

export const MAGIC_HEADERS = {
  pdf: Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]),
  jpg: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
  png: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  webp: Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
  gif: Buffer.from('GIF89a\x01\x00\x01\x00', 'ascii'),
  bmp: Buffer.from('BM\x46\x00\x00\x00\x00\x00\x00\x00\x36\x00\x00\x00', 'ascii'),
  tiff: Uint8Array.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]),
  avif: Buffer.from('\x00\x00\x00\x1cftypavif\x00\x00\x00\x00avifmif1', 'ascii'),
  heic: Buffer.from('\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic', 'ascii'),
  invalidHtml: Buffer.from('<html><script>alert(1)</script></html>', 'utf8'),
} as const;

export function createOrderTestHarness(options?: {
  uploadsEnabled?: boolean;
  maxActiveSessionsPerShop?: number;
  orderRateLimits?: OrderRateLimitOptions;
  s3Outage?: boolean;
}) {
  const authStore = createInMemoryAuthStore();
  const shopRepos = createInMemoryShopRepo(authStore);
  const orderStore = createInMemoryOrderStore();
  const s3Objects = new Map<string, MockStoredObject>();
  const loggedMessages: unknown[] = [];
  let nowMs = Date.UTC(2026, 11, 12, 10, 0, 0);

  const requireMockObject = (key: string): MockStoredObject => {
    if (options?.s3Outage) {
      throw createServiceUnavailableError('S3 outage simulated');
    }
    const obj = s3Objects.get(key);
    if (!obj) {
      throw createNotFoundError('Uploaded object not found in storage');
    }
    return obj;
  };

  const rootPrefix = 'printdesk/development';
  const storage: OrderStorageAdapter = {
    rootPrefix,
    async createPresignedUpload(input) {
      if (options?.s3Outage) {
        throw createServiceUnavailableError('S3 outage simulated');
      }
      const key = buildTemporaryUploadKey(rootPrefix, input.shopId, input.orderId, input.uploadId);
      return {
        uploadUrl: `https://s3.example.invalid/${key}`,
        key,
        expiresInSeconds: input.ttlSeconds ?? 120,
        uploadExpiresAt: new Date((input.now?.getTime() ?? nowMs) + 120_000),
        requiredHeaders: { 'content-type': input.contentType },
      };
    },
    async promoteVerifiedUpload(input) {
      return {
        key: buildOrderAssetKey(
          rootPrefix,
          input.shopId,
          input.orderId,
          'originals',
          input.assetId,
        ),
        eTag: input.expectedETag,
        versionId: input.expectedVersionId ?? null,
      };
    },
    async openAuthenticatedAssetStream() {
      throw createNotFoundError('Unused in 06C');
    },
    async headOrderAsset({ key }) {
      if (options?.s3Outage) {
        throw createServiceUnavailableError('S3 outage simulated');
      }
      const obj = s3Objects.get(key);
      if (!obj) {
        return { exists: false, size: null, eTag: null, versionId: null };
      }
      return {
        exists: true,
        size: obj.contentLength,
        eTag: obj.eTag,
        versionId: obj.versionId,
      };
    },
    async readStagingHeaderBytes({ key }) {
      return requireMockObject(key).header;
    },
    async deleteOrderAsset() {
      return { deletedCount: 0, verifiedEmpty: true };
    },
    async deleteOrderAssetsByPrefix() {
      return { deletedCount: 0, verifiedEmpty: true };
    },
  };

  const orderService = createOrderService({
    shopRepos,
    orderPersistence: orderStore.persistence,
    storage,
    uploadsEnabled: options?.uploadsEnabled ?? true,
    trackingTokenSecret: 'test_tracking_secret_with_more_than_32_characters',
    maxActiveSessionsPerShop: options?.maxActiveSessionsPerShop,
    now: () => new Date(nowMs),
  });

  const app = createApp({
    orderService,
    orderRateLimits: options?.orderRateLimits,
    logger: {
      debug: () => undefined,
      info: () => undefined,
      warn: (_msg, meta) => {
        loggedMessages.push(meta);
      },
      error: (_msg, meta) => {
        loggedMessages.push(meta);
      },
    },
  });

  return {
    app,
    shopRepos,
    orderStore,
    orderService,
    s3Objects,
    loggedMessages,
    async createShop(name: string, slug: string, isActive = true) {
      const shop = await shopRepos.createShopWithOwner({
        name,
        slug,
        ownerUserId: authStore.nextId('owner'),
      });
      if (!isActive) {
        await shopRepos.updateShopById(shop.id, { isActive: false });
      }
      return shop;
    },
    putMockUploadFromUrl(
      uploadUrl: string,
      header: Uint8Array,
      contentLength: number,
      tagSuffix = '1',
    ) {
      const key = uploadUrl.replace('https://s3.example.invalid/', '');
      s3Objects.set(key, {
        header,
        contentLength,
        eTag: `etag-${tagSuffix}`,
        versionId: `ver-${tagSuffix}`,
      });
      return key;
    },
    advanceMs(ms: number) {
      nowMs += ms;
    },
  };
}

export function makeSingleFileInitBody(
  idempotencyKey: string,
  overrides: {
    customerName?: string;
    expiryHours?: number;
    filename?: string;
    mimeType?: string;
    sizeBytes?: number;
  } = {},
) {
  return {
    customerName: overrides.customerName ?? 'Ravi',
    ...(overrides.expiryHours !== undefined ? { expiryHours: overrides.expiryHours } : {}),
    idempotencyKey,
    files: [
      {
        clientFileId: 'c1',
        originalFilename: overrides.filename ?? 'doc.pdf',
        mimeType: overrides.mimeType ?? 'application/pdf',
        sizeBytes: overrides.sizeBytes ?? 1024,
      },
    ],
  };
}
