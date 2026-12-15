import { describe, expect, it, vi } from 'vitest';
import { ORDER_ROUTES, type UserRole } from '@printdesk/contracts';
import { buildOrderAssetKey } from '@printdesk/server-core';
import { executeAuthorizedOrderFileStream } from '../services/orderDownload.js';
import { signInTestUser } from './authHarness.js';
import { fillRouteParams, invokeApp } from './httpHelper.js';
import { createDashboardHarness } from './operatorOrderHarness.js';

describe('Order file stream direct-URL, membership, and cleanup security guards', () => {
  it('blocks direct browser tab navigation, removed-member stream access, and cleaned/deleted files on /stream', async () => {
    const h = createDashboardHarness();
    const owner = await signInTestUser(h.app, h.sentOtps, 'stream-owner@printdesk.test');
    const operator = await signInTestUser(h.app, h.sentOtps, 'stream-op@printdesk.test');
    const outsider = await signInTestUser(h.app, h.sentOtps, 'stream-other@printdesk.test');

    const ownerUser = Array.from(h.authStore.users.values()).find(
      (u) => u.email === 'stream-owner@printdesk.test',
    )!;
    const opUser = Array.from(h.authStore.users.values()).find(
      (u) => u.email === 'stream-op@printdesk.test',
    )!;
    const shop = await h.shopRepos.createShopWithOwner({
      name: 'Stream Guard Shop',
      slug: 'stream-guard-shop',
      ownerUserId: ownerUser.id,
    });
    const opMembership = await h.shopRepos.upsertMembership({
      shopId: shop.id,
      userId: opUser.id,
      role: 'OPERATOR',
    });

    const seeded = await h.seedOrder({
      shopId: shop.id,
      orderNumber: 'PD-2099',
      customerName: 'Raju',
      files: [
        { assetId: 'as_guard', filename: 'photo.jpg', ext: 'jpg', mime: 'image/jpeg', size: 12 },
      ],
    });
    const file = seeded.files[0]!;
    const key = buildOrderAssetKey(
      h.rootPrefix,
      shop.id,
      seeded.order.id,
      'originals',
      file.assetId,
    );
    await h.orderStore.persistence.orders.updateFileScanOutcome({
      fileId: file.id,
      shopId: shop.id,
      scanStatus: 'VALIDATED',
      stage: 'originals',
      storageKey: key,
      stagingKey: null,
    });
    h.storedBytes.set(key, { bytes: Buffer.from('JPEG-OK'), mime: 'image/jpeg' });

    const streamUrl = fillRouteParams(ORDER_ROUTES.orderFileStream, {
      shopId: shop.id,
      orderId: seeded.order.id,
      fileId: file.id,
    });
    const expectStreamStatus = async (headers: Record<string, string>, expected: number) =>
      expect((await invokeApp(h.app, 'GET', streamUrl, { headers })).status).toBe(expected);

    expect((await invokeApp(h.app, 'GET', streamUrl)).status).toBe(401);
    await expectStreamStatus({ cookie: outsider.cookie }, 403);
    await expectStreamStatus({ cookie: owner.cookie, 'sec-fetch-mode': 'navigate' }, 403);
    await expectStreamStatus({ cookie: owner.cookie, 'sec-fetch-dest': 'document' }, 403);
    await expectStreamStatus({ cookie: operator.cookie, 'sec-fetch-dest': 'image' }, 200);

    await h.shopRepos.removeMembershipById(shop.id, opMembership.id);
    await expectStreamStatus({ cookie: operator.cookie }, 403);

    const storedOrder = h.orderStore.orders.find((o) => o.order.id === seeded.order.id)!;
    storedOrder.files[0]!.storageKey = null;
    await expectStreamStatus({ cookie: owner.cookie }, 403);

    storedOrder.files[0]!.storageKey = key;
    storedOrder.order.storageCleanupStatus = 'VERIFIED';
    await expectStreamStatus({ cookie: owner.cookie }, 403);

    storedOrder.order.storageCleanupStatus = 'NONE';
    await h.shopRepos.updateShopById(shop.id, { isActive: false });
    await expectStreamStatus({ cookie: owner.cookie }, 403);

    await h.shopRepos.updateShopById(shop.id, { isActive: true });
    ownerUser.isActive = false;
    await expectStreamStatus({ cookie: owner.cookie }, 401);

    // Direct service guard fails closed when actorUserId is missing or role lacks canOperateOrders
    await expect(
      executeAuthorizedOrderFileStream({
        shopId: shop.id,
        orderId: seeded.order.id,
        fileId: file.id,
        orders: h.orderStore.persistence.orders,
        storage: null,
        now: new Date(),
      }),
    ).rejects.toThrow(/Active shop membership is required/i);

    await expect(
      executeAuthorizedOrderFileStream({
        shopId: shop.id,
        orderId: seeded.order.id,
        fileId: file.id,
        actorUserId: ownerUser.id,
        fallbackRole: 'VIEWER' as unknown as UserRole,
        orders: h.orderStore.persistence.orders,
        storage: null,
        now: new Date(),
      }),
    ).rejects.toThrow(/Active shop membership is required/i);
  });

  it('reuses request-scoped auth/membership context and avoids duplicate order reads on /stream', async () => {
    const h = createDashboardHarness();
    const owner = await signInTestUser(h.app, h.sentOtps, 'stream-spy@printdesk.test');
    const ownerUser = Array.from(h.authStore.users.values()).find(
      (u) => u.email === 'stream-spy@printdesk.test',
    )!;
    const shop = await h.shopRepos.createShopWithOwner({
      name: 'Spy Shop',
      slug: 'spy-shop',
      ownerUserId: ownerUser.id,
    });
    const seeded = await h.seedOrder({
      shopId: shop.id,
      orderNumber: 'PD-2100',
      customerName: 'Asha',
      files: [{ assetId: 'as_spy', filename: 'p.jpg', ext: 'jpg', mime: 'image/jpeg', size: 8 }],
    });
    const file = seeded.files[0]!;
    const key = buildOrderAssetKey(
      h.rootPrefix,
      shop.id,
      seeded.order.id,
      'originals',
      file.assetId,
    );
    await h.orderStore.persistence.orders.updateFileScanOutcome({
      fileId: file.id,
      shopId: shop.id,
      scanStatus: 'VALIDATED',
      stage: 'originals',
      storageKey: key,
      stagingKey: null,
    });
    h.storedBytes.set(key, { bytes: Buffer.from('JPEGDATA'), mime: 'image/jpeg' });

    const findOrderSpy = vi.spyOn(h.orderStore.persistence.orders, 'findOrderByIdScoped');
    const findUserSpy = vi.spyOn(h.authStore.authRepos, 'findUserById');
    const findShopSpy = vi.spyOn(h.shopRepos, 'findShopById');
    const findMembershipSpy = vi.spyOn(h.shopRepos, 'findMembership');

    const streamUrl = fillRouteParams(ORDER_ROUTES.orderFileStream, {
      shopId: shop.id,
      orderId: seeded.order.id,
      fileId: file.id,
    });
    const res = await invokeApp(h.app, 'GET', streamUrl, { headers: { cookie: owner.cookie } });
    expect(res.status).toBe(200);
    expect(findOrderSpy).toHaveBeenCalledTimes(1);
    expect(findUserSpy).toHaveBeenCalledTimes(1);
    expect(findShopSpy).not.toHaveBeenCalled();
    expect(findMembershipSpy).not.toHaveBeenCalled();
  });
});
