import { describe, expect, it, vi } from 'vitest';
import {
  buildTemporaryUploadKey,
  type ExpectedUploadFileInput,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import { createAuthService } from '../services/auth.service.js';
import { createOrderEventsBroker } from '../services/orderEventsBroker.js';
import { createShopService } from '../services/shop.service.js';
import { createShopProfileController } from '../controllers/shopProfile.controller.js';
import {
  ORDER_S3_VERIFICATION_CONCURRENCY,
  verifyStagingFilesForOrder,
} from '../services/orderVerification.js';
import { resolveShopOwnerUserId } from '../services/subscriptionGate.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';
import { createInMemorySubscriptionPersistence } from './inMemorySubscriptionRepo.js';
import { MAGIC_HEADERS } from './fileFixtures.js';

describe('Phase 04 backend hot-path query and S3 optimizations', () => {
  it('avoids duplicate membership and owner queries in getShopDetail and subscription resolution', async () => {
    const store = createInMemoryAuthStore();
    const shopRepos = createInMemoryShopRepo(store);
    const subPersistence = createInMemorySubscriptionPersistence(store.nextId, () => new Date());
    const owner = await store.authRepos.findOrCreateUserByEmail('perf-owner@printdesk.test');
    const shopService = createShopService({
      shopRepos,
      subscriptionRepos: subPersistence.subscriptions,
      authRepos: store.authRepos,
    });
    const created = await shopService.createShop(owner.id, {
      name: 'Perf Studio',
      slug: 'perf-studio',
    });

    const listMembersSpy = vi.spyOn(shopRepos, 'listMembersByShopId');
    const findMembershipSpy = vi.spyOn(shopRepos, 'findMembership');
    const findOwnerOnlySpy = vi.spyOn(shopRepos, 'findActiveOwnerUserIdByShopId');

    const detail = await shopService.getShopDetail(created.id, owner.id, 'OWNER');
    expect(detail.id).toBe(created.id);
    expect(findMembershipSpy).not.toHaveBeenCalled();
    expect(listMembersSpy).toHaveBeenCalledTimes(1);
    expect(findOwnerOnlySpy).not.toHaveBeenCalled();

    listMembersSpy.mockClear();
    const ownerId = await resolveShopOwnerUserId(shopRepos, created.id);
    expect(ownerId).toBe(owner.id);
    expect(findOwnerOnlySpy).toHaveBeenCalledTimes(1);
    expect(listMembersSpy).not.toHaveBeenCalled();
  });

  it('resolves user and memberships concurrently in resolveSession and enforces inactive user revocation', async () => {
    const store = createInMemoryAuthStore();
    const shopRepos = createInMemoryShopRepo(store);
    const user = await store.authRepos.findOrCreateUserByEmail('session-perf@printdesk.test');
    const authService = createAuthService({
      repos: store.authRepos,
      shopRepos,
      sendOtpEmail: async () => undefined,
      config: {
        sessionSecret: 'test_secret_with_more_than_thirty_two_characters',
        sessionTtlDays: 7,
        otpExpiryMinutes: 10,
        otpMaxAttempts: 5,
        otpResendCooldownSeconds: 60,
      },
    });
    await authService.requestOtp({ email: user.email });
    const session = await store.authRepos.createSession({
      userId: user.id,
      tokenHash: 'ignored_hash',
      csrfTokenHash: 'ignored_csrf',
      activeShopId: null,
      expiresAt: new Date(Date.now() + 60_000),
    });

    const trace: string[] = [];
    const origFindUser = store.authRepos.findUserById.bind(store.authRepos);
    const origListMemberships = shopRepos.listMembershipsForUser.bind(shopRepos);

    vi.spyOn(store.authRepos, 'findUserById').mockImplementation(async (uid) => {
      trace.push('user:start');
      await new Promise((r) => setTimeout(r, 10));
      trace.push('user:end');
      return origFindUser(uid);
    });
    vi.spyOn(shopRepos, 'listMembershipsForUser').mockImplementation(async (uid) => {
      trace.push('memberships:start');
      await new Promise((r) => setTimeout(r, 10));
      trace.push('memberships:end');
      return origListMemberships(uid);
    });

    vi.spyOn(store.authRepos, 'findActiveSessionByTokenHash').mockResolvedValueOnce(session);
    const ctx = await authService.resolveSession('raw_token_1');
    expect(ctx.authenticated).toBe(true);
    expect(trace.slice(0, 2)).toEqual(['user:start', 'memberships:start']);

    vi.spyOn(store.authRepos, 'findActiveSessionByTokenHash').mockResolvedValueOnce(session);
    const shopCtx = await authService.resolveSession('raw_token_1', {
      includePlatformAccess: false,
    });
    expect(shopCtx.authenticated).toBe(true);
    expect(shopCtx.platformAccess).toBeUndefined();

    const storedUser = store.users.get(user.id)!;
    storedUser.isActive = false;
    vi.spyOn(store.authRepos, 'findActiveSessionByTokenHash').mockResolvedValueOnce(session);
    const disabledCtx = await authService.resolveSession('raw_token_1');
    expect(disabledCtx.authenticated).toBe(false);
  });

  it('verifies staging files with bounded concurrency preserving file order and reads head/tail in parallel', async () => {
    let activeHeads = 0;
    let peakHeads = 0;
    let activeRanges = 0;
    let peakRanges = 0;

    const expectedFiles: ExpectedUploadFileInput[] = [0, 1, 2, 3].map((idx) => ({
      assetId: `as_p4_${idx}`,
      clientFileId: `cf_p4_${idx}`,
      uploadId: `up_p4_${idx}`,
      originalFilename: `doc-${idx}.png`,
      extension: 'png',
      mimeType: 'image/png',
      declaredSizeBytes: 12_000,
      stagingKey: buildTemporaryUploadKey('printdesk/test', 'shop_1', 'stg_ord_1', `up_p4_${idx}`),
    }));

    const mockStorage = {
      rootPrefix: 'printdesk/test',
      async headOrderAsset() {
        activeHeads += 1;
        peakHeads = Math.max(peakHeads, activeHeads);
        await new Promise((r) => setTimeout(r, 12));
        activeHeads -= 1;
        return { exists: true, size: 12_000, eTag: 'etag-1', versionId: 'v1' };
      },
      async readStagingByteRange() {
        activeRanges += 1;
        peakRanges = Math.max(peakRanges, activeRanges);
        await new Promise((r) => setTimeout(r, 10));
        activeRanges -= 1;
        return MAGIC_HEADERS.png;
      },
    } as unknown as OrderStorageAdapter;

    const verified = await verifyStagingFilesForOrder(mockStorage, {
      id: 'sess_p4',
      shopId: 'shop_1',
      customerName: 'Test',
      printInstructions: '',
      expiryHours: 24,
      downloadAuthorized: false,
      status: 'INITIATED',
      initIdempotencyKey: 'init_1',
      commitIdempotencyKey: null,
      recoveryTokenCiphertext: null,
      orderId: null,
      expiresAt: new Date(Date.now() + 60_000),
      expectedFiles,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(ORDER_S3_VERIFICATION_CONCURRENCY).toBe(2);
    expect(peakHeads).toBe(2);
    expect(peakRanges).toBeGreaterThanOrEqual(2);
    expect(verified.map((v) => v.expected.assetId)).toEqual(expectedFiles.map((f) => f.assetId));
  });

  it('emits immutable cache headers only when ?v matches current shop logo assetId', async () => {
    const shopService = {
      openPublicShopLogoStream: vi.fn(async (_slug: string, version?: string) => ({
        stream: {
          contentType: 'image/png',
          contentLength: 4,
          body: (async function* () {
            yield MAGIC_HEADERS.png.slice(0, 4);
          })(),
        },
        mimeType: 'image/png',
        versionMatched: version === 'logo_v99',
      })),
    } as unknown as Parameters<typeof createShopProfileController>[0];

    const controller = createShopProfileController(shopService);

    const requestLogo = (version?: string) =>
      new Promise<Record<string, string>>((resolve) => {
        const headers: Record<string, string> = {};
        const mockRes = {
          status: vi.fn().mockReturnThis(),
          setHeader: vi.fn((k: string, v: string) => {
            headers[k] = v;
          }),
          once: vi.fn(),
          on: vi.fn(),
          emit: vi.fn(),
          write: vi.fn(() => true),
          end: vi.fn(() => resolve(headers)),
          headersSent: false,
          writableEnded: false,
        };
        void controller.getPublicLogo(
          { params: { shopSlug: 'demo' }, query: version ? { v: version } : {} } as never,
          mockRes as never,
          vi.fn(),
        );
      });

    const matchedHeaders = await requestLogo('logo_v99');
    expect(matchedHeaders['Cache-Control']).toBe('public, max-age=31536000, immutable');

    const unversionedHeaders = await requestLogo();
    expect(unversionedHeaders['Cache-Control']).toBe(
      'public, max-age=300, stale-while-revalidate=600',
    );
  });

  it('skips OrderFile polling in SSE broker when pollFileUpdates is disabled', async () => {
    const listOrders = vi.fn(async () => []);
    const listFiles = vi.fn(async () => []);
    const broker = createOrderEventsBroker({
      orders: { listUpdatedOrdersSince: listOrders, listUpdatedOrderFilesSince: listFiles },
      pollIntervalMs: 15,
      pollFileUpdates: false,
    });
    const unsub = broker.subscribe('shop_sse', () => undefined);
    await new Promise((r) => setTimeout(r, 40));
    expect(listOrders).toHaveBeenCalled();
    expect(listFiles).not.toHaveBeenCalled();
    unsub();
    broker.closeAll();
  });
});
