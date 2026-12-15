import { Readable } from 'node:stream';
import type { OperatorOrderSseEvent } from '@printdesk/contracts';
import {
  createNotFoundError,
  hashOpaqueToken,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import { createApp } from '../app.js';
import {
  createAccountService,
  createOperatorOrderService,
  createOrderEventsBroker,
  createOrderService,
  createSavedLayoutService,
  createShopService,
  createStaffInvitationService,
} from '../services/index.js';
import { createHarnessAuthService, type SentInviteRecord } from './authHarness.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import {
  createInMemoryActivityRepo,
  createInMemoryInvitationRepo,
} from './inMemoryInvitationRepo.js';
import { createInMemorySavedLayoutRepo } from './inMemoryLayoutRepo.js';
import { createInMemoryOrderStore } from './inMemoryOrderRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';

export function createDashboardHarness(options?: { pollIntervalMs?: number }) {
  const authStore = createInMemoryAuthStore();
  const shopRepos = createInMemoryShopRepo(authStore);
  const orderStore = createInMemoryOrderStore();
  const layoutRepo = createInMemorySavedLayoutRepo();
  const sentOtps: Array<{ email: string; code: string }> = [];
  const sentInvites: SentInviteRecord[] = [];
  const sseEvents: OperatorOrderSseEvent[] = [];
  let nowMs = Date.UTC(2026, 11, 12, 10, 0, 0);

  const rootPrefix = 'printdesk/development';
  const storedBytes = new Map<string, { bytes: Buffer; mime: string }>();
  const storage: Pick<OrderStorageAdapter, 'rootPrefix' | 'openAuthenticatedAssetStream'> = {
    rootPrefix,
    async openAuthenticatedAssetStream({ key, range }) {
      const entry = storedBytes.get(key);
      if (!entry) throw createNotFoundError('Asset missing');
      if (range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(range);
        const start = Number(match?.[1] ?? 0);
        const end = match?.[2] ? Number(match[2]) : entry.bytes.length - 1;
        const slice = entry.bytes.subarray(start, end + 1);
        return {
          body: Readable.from([slice]),
          statusCode: 206,
          contentType: entry.mime,
          contentLength: slice.length,
          contentRange: `bytes ${start}-${end}/${entry.bytes.length}`,
          acceptRanges: 'bytes',
        };
      }
      return {
        body: Readable.from([entry.bytes]),
        statusCode: 200,
        contentType: entry.mime,
        contentLength: entry.bytes.length,
        contentRange: null,
        acceptRanges: 'bytes',
      };
    },
    async deleteOrderAsset({ key }) {
      const existed = storedBytes.delete(key);
      return { deletedCount: existed ? 1 : 0, verifiedEmpty: !storedBytes.has(key) };
    },
    async deleteOrderAssetsByPrefix({ orderPrefix }) {
      const prefix = orderPrefix.endsWith('/') ? orderPrefix : `${orderPrefix}/`;
      let deletedCount = 0;
      for (const key of Array.from(storedBytes.keys())) {
        if (key.startsWith(prefix)) {
          storedBytes.delete(key);
          deletedCount += 1;
        }
      }
      return { deletedCount, verifiedEmpty: true };
    },
  };

  const eventsBroker = createOrderEventsBroker({
    orders: orderStore.persistence.orders,
    pollIntervalMs: options?.pollIntervalMs ?? 0,
    now: () => new Date(nowMs),
  });
  const authService = createHarnessAuthService({
    repos: authStore.authRepos,
    shopRepos,
    sentOtps,
    getNowMs: () => nowMs,
  });
  const accountService = createAccountService({
    repos: authStore.authRepos,
    shopRepos,
    sendOtpEmail: async () => undefined,
    config: authService.config,
    now: () => new Date(nowMs),
  });
  const invitationRepos = createInMemoryInvitationRepo(authStore, shopRepos, () => nowMs);
  const activityRepos = createInMemoryActivityRepo(authStore, orderStore);
  const shopService = createShopService({
    shopRepos,
    activityRepos,
    authRepos: authStore.authRepos,
  });
  const invitationService = createStaffInvitationService({
    shopRepos,
    invitationRepos,
    authRepos: authStore.authRepos,
    sendInvitationEmail: async (payload) => {
      sentInvites.push(payload);
    },
    tokenSecret: 'test_secret_with_more_than_thirty_two_characters',
    appBaseUrl: 'https://printdesk.test',
    now: () => new Date(nowMs),
  });
  const operatorOrderService = createOperatorOrderService({
    orders: orderStore.persistence.orders,
    storage: storage as OrderStorageAdapter,
    authRepos: authStore.authRepos,
    shopRepos,
    onOrderEvent: (event) => {
      sseEvents.push(event);
      eventsBroker.publish(event);
    },
    now: () => new Date(nowMs),
  });
  const orderService = createOrderService({
    shopRepos,
    authRepos: authStore.authRepos,
    orderPersistence: { ...orderStore.persistence, layouts: layoutRepo },
    storage: storage as OrderStorageAdapter,
    uploadsEnabled: true,
    trackingTokenSecret: 'test_tracking_secret_with_more_than_32_characters',
    onOrderEvent: (event) => eventsBroker.publish(event),
    now: () => new Date(nowMs),
  });
  const savedLayoutService = createSavedLayoutService({
    orders: orderStore.persistence.orders,
    layouts: layoutRepo,
    now: () => new Date(nowMs),
  });

  const app = createApp({
    authService,
    accountService,
    shopService,
    invitationService,
    orderService,
    operatorOrderService,
    savedLayoutService,
    orderEventsBroker: eventsBroker,
  });

  return {
    app,
    authStore,
    shopRepos,
    sentOtps,
    sentInvites,
    orderStore,
    eventsBroker,
    sseEvents,
    storedBytes,
    rootPrefix,
    advanceMs: (ms: number) => {
      nowMs += ms;
    },
    seedOrder(input: {
      shopId: string;
      orderNumber: string;
      customerName: string;
      rawToken?: string;
      instructions?: string;
      downloadAuthorized?: boolean;
      completedAtMs?: number;
      files?: Array<{
        assetId: string;
        filename: string;
        ext: 'jpg' | 'pdf';
        mime: 'image/jpeg' | 'application/pdf';
        size: number;
      }>;
    }) {
      const ts = new Date(input.completedAtMs ?? nowMs);
      return orderStore.persistence.orders.createOrderWithFiles({
        shopId: input.shopId,
        orderNumber: input.orderNumber,
        customerName: input.customerName,
        printInstructions: input.instructions ?? '',
        downloadAuthorized: input.downloadAuthorized ?? false,
        trackingTokenHash: hashOpaqueToken(
          input.rawToken ?? `${input.orderNumber}_${'x'.repeat(35)}`,
        ),
        retentionHours: 24,
        uploadCompletedAt: ts,
        expiresAt: new Date(ts.getTime() + 24 * 3600_000),
        files: (input.files ?? []).map((f, idx) => ({
          assetId: f.assetId,
          uploadId: `u_${idx + 1}`,
          originalFilename: f.filename,
          extension: f.ext,
          mimeType: f.mime,
          sizeBytes: f.size,
          stagingKey: `st/${f.assetId}`,
          eTag: `e_${idx}`,
          versionId: `v_${idx}`,
        })),
      });
    },
  };
}
