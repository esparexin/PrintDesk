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
import { createInMemorySubscriptionPersistence } from './inMemorySubscriptionRepo.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryOrderStore } from './inMemoryOrderRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';
export { MAGIC_HEADERS } from './fileFixtures.js';
export { invokeApp } from './httpHelper.js';

export interface MockStoredObject {
  contentLength: number;
  header: Uint8Array;
  tail: Uint8Array;
  eTag: string;
  versionId: string;
}

export function createOrderTestHarness(options?: {
  uploadsEnabled?: boolean;
  externalMalwareScanEnabled?: boolean;
  maxActiveSessionsPerShop?: number;
  orderRateLimits?: OrderRateLimitOptions;
  s3Outage?: boolean;
}) {
  const authStore = createInMemoryAuthStore();
  let nowMs = Date.UTC(2026, 11, 12, 10, 0, 0);
  const shopRepos = createInMemoryShopRepo(authStore, () => new Date(nowMs));
  const subscriptionPersistence = createInMemorySubscriptionPersistence(
    authStore.nextId,
    () => new Date(nowMs),
  );
  const orderStore = createInMemoryOrderStore();
  const s3Objects = new Map<string, MockStoredObject>();
  const loggedMessages: unknown[] = [];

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
        stagingDeleted: true,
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
    async readStagingByteRange({ key, start, expectedETag, expectedVersionId }) {
      const obj = requireMockObject(key);
      if (expectedETag && obj.eTag !== expectedETag) {
        throw createNotFoundError('Staged object ETag changed during validation');
      }
      if (expectedVersionId && obj.versionId !== expectedVersionId) {
        throw createNotFoundError('Staged object VersionId changed during validation');
      }
      return start === 0 ? obj.header : obj.tail;
    },
    async deleteOrderAsset({ key }) {
      const existed = s3Objects.delete(key);
      return { deletedCount: existed ? 1 : 0, verifiedEmpty: !s3Objects.has(key) };
    },
    async deleteOrderAssetsByPrefix() {
      return { deletedCount: 0, verifiedEmpty: true };
    },
  };

  const orderService = createOrderService({
    shopRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos: authStore.authRepos,
    orderPersistence: orderStore.persistence,
    storage,
    uploadsEnabled: options?.uploadsEnabled ?? true,
    externalMalwareScanEnabled: options?.externalMalwareScanEnabled ?? false,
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
    authStore,
    shopRepos,
    subscriptionPersistence,
    orderStore,
    orderService,
    s3Objects,
    loggedMessages,
    async createShop(name: string, slug: string, isActive = true) {
      const owner = await authStore.authRepos.findOrCreateUserByEmail(
        `${slug}-owner@printdesk.test`,
      );
      const shop = await shopRepos.createShopWithOwner({
        name,
        slug,
        ownerUserId: owner.id,
      });
      await subscriptionPersistence.subscriptions.ensureTrialForOwner(owner.id, new Date(nowMs));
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
      const patched = Uint8Array.from(header);
      if (
        patched.length >= 12 &&
        Buffer.from(patched.subarray(0, 4)).toString('ascii') === 'RIFF'
      ) {
        Buffer.from(patched.buffer).writeUInt32LE(Math.max(12, contentLength - 8), 4);
      }
      if (patched.length >= 26 && patched[0] === 0x42 && patched[1] === 0x4d) {
        Buffer.from(patched.buffer).writeUInt32LE(contentLength, 2);
      }
      s3Objects.set(key, {
        header: patched,
        tail: patched,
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
