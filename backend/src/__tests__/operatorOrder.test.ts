import { describe, expect, it } from 'vitest';
import {
  ORDER_ROUTES,
  SHOP_ROUTES,
  type OperatorOrderDetailDto,
  type OperatorOrderListResponse,
  type PublicOrderTrackingDto,
} from '@printdesk/contracts';
import { buildOrderAssetKey } from '@printdesk/server-core';
import { inviteAndAcceptMember, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createDashboardHarness } from './operatorOrderHarness.js';

function routePath(template: string, params: Record<string, string>): string {
  let out = template;
  for (const [k, v] of Object.entries(params)) out = out.replace(`:${k}`, v);
  return out;
}

describe('Phase 07 operator order queue, status workflow, SSE broker, and file streaming', () => {
  it('enforces shop isolation, search/pagination, status transitions, and secure file streaming', async () => {
    const h = createDashboardHarness();
    const ownerA = await signInTestUser(h.app, h.sentOtps, 'owner-a@printdesk.test');
    const opA = await signInTestUser(h.app, h.sentOtps, 'operator-a@printdesk.test');
    const ownerB = await signInTestUser(h.app, h.sentOtps, 'owner-b@printdesk.test');

    const shopAId = (
      await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
        headers: { cookie: ownerA.cookie, 'x-csrf-token': ownerA.csrfToken },
        body: { name: 'Shop A', slug: 'shop-a' },
      })
    ).json<{ id: string }>().id;
    await inviteAndAcceptMember({
      app: h.app,
      sentInvites: h.sentInvites,
      owner: ownerA,
      invitee: { ...opA, email: 'operator-a@printdesk.test' },
      shopId: shopAId,
      role: 'OPERATOR',
    });
    const shopBId = (
      await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
        headers: { cookie: ownerB.cookie, 'x-csrf-token': ownerB.csrfToken },
        body: { name: 'Shop B', slug: 'shop-b' },
      })
    ).json<{ id: string }>().id;

    const rawTokenA = 'a'.repeat(40);
    const t0 = Date.UTC(2026, 11, 12, 9, 0, 0);
    const { order: ordA1 } = await h.seedOrder({
      shopId: shopAId,
      orderNumber: 'PD-1001',
      customerName: 'Kalyan',
      rawToken: rawTokenA,
      instructions: '2 copies A4',
      completedAtMs: t0,
    });
    await h.seedOrder({
      shopId: shopAId,
      orderNumber: 'PD-1002',
      customerName: 'Ananya',
      instructions: 'Color glossy',
      completedAtMs: t0 + 3600_000,
      files: [
        { assetId: 'asset_1', filename: 'photo.jpg', ext: 'jpg', mime: 'image/jpeg', size: 10 },
        { assetId: 'asset_2', filename: 'photo.jpg', ext: 'jpg', mime: 'image/jpeg', size: 12 },
        { assetId: 'asset_3', filename: 'virus.pdf', ext: 'pdf', mime: 'application/pdf', size: 8 },
      ],
    });
    await h.seedOrder({
      shopId: shopBId,
      orderNumber: 'PD-1001',
      customerName: 'Other Customer',
      completedAtMs: t0 + 3900_000,
    });

    const listPath = routePath(ORDER_ROUTES.listOrders, { shopId: shopAId });
    expect((await invokeApp(h.app, 'GET', listPath)).status).toBe(401);
    expect(
      (await invokeApp(h.app, 'GET', listPath, { headers: { cookie: ownerB.cookie } })).status,
    ).toBe(403);

    const listDto = (
      await invokeApp(h.app, 'GET', `${listPath}?page=1&limit=1`, {
        headers: { cookie: opA.cookie },
      })
    ).json<OperatorOrderListResponse>();
    expect(listDto.pagination.total).toBe(2);
    expect(listDto.items[0]?.orderNumber).toBe('PD-1002');
    const ordA2Id = listDto.items[0]!.id;

    const searchDto = (
      await invokeApp(h.app, 'GET', `${listPath}?q=Kalyan`, { headers: { cookie: ownerA.cookie } })
    ).json<OperatorOrderListResponse>();
    expect(searchDto.items.map((o) => o.orderNumber)).toEqual(['PD-1001']);

    expect(
      (
        await invokeApp(
          h.app,
          'GET',
          routePath(ORDER_ROUTES.orderDetail, { shopId: shopBId, orderId: ordA2Id }),
          { headers: { cookie: ownerB.cookie } },
        )
      ).status,
    ).toBe(404);
    const detail = (
      await invokeApp(
        h.app,
        'GET',
        routePath(ORDER_ROUTES.orderDetail, { shopId: shopAId, orderId: ordA2Id }),
        { headers: { cookie: opA.cookie } },
      )
    ).json<OperatorOrderDetailDto>();
    expect(detail.files).toHaveLength(3);
    expect(detail.files[0]!.assetId).not.toBe(detail.files[1]!.assetId);

    const entryA2 = h.orderStore.orders.find((o) => o.order.id === ordA2Id)!;
    const [f1, f2, f3] = entryA2.files as [
      (typeof entryA2.files)[0],
      (typeof entryA2.files)[0],
      (typeof entryA2.files)[0],
    ];
    const storageKey1 = buildOrderAssetKey(h.rootPrefix, shopAId, ordA2Id, 'originals', f1.assetId);
    f1.scanStatus = 'VALIDATED';
    f1.stage = 'originals';
    f1.storageKey = storageKey1;
    h.storedBytes.set(storageKey1, { bytes: Buffer.from('JPEGDATA01'), mime: 'image/jpeg' });
    f3.scanStatus = 'INFECTED';

    const streamUrl = (fileId: string) =>
      routePath(ORDER_ROUTES.orderFileStream, { shopId: shopAId, orderId: ordA2Id, fileId });
    const streamF1 = await invokeApp(h.app, 'GET', streamUrl(f1.id), {
      headers: { cookie: opA.cookie },
    });
    expect(streamF1.status).toBe(200);
    expect(streamF1.headers['cache-control']).toContain('no-store');
    expect(streamF1.headers['cross-origin-resource-policy']).toBe('same-site');
    expect(streamF1.headers['x-content-type-options']).toBe('nosniff');
    expect(streamF1.rawBody().toString('utf8')).toBe('JPEGDATA01');

    const rangeF1 = await invokeApp(h.app, 'GET', streamUrl(f1.id), {
      headers: { cookie: opA.cookie, range: 'bytes=0-3' },
    });
    expect(rangeF1.status).toBe(206);
    expect(rangeF1.rawBody().toString('utf8')).toBe('JPEG');
    expect(
      (await invokeApp(h.app, 'GET', streamUrl(f2.id), { headers: { cookie: opA.cookie } })).status,
    ).toBe(403);
    expect(
      (await invokeApp(h.app, 'GET', streamUrl(f3.id), { headers: { cookie: opA.cookie } })).status,
    ).toBe(403);

    const seenSse: string[] = [];
    const unsub = h.eventsBroker.subscribe(shopAId, (ev) => seenSse.push(ev.type));
    const statusUrl = routePath(ORDER_ROUTES.updateOrderStatus, {
      shopId: shopAId,
      orderId: ordA1.id,
    });
    expect(
      (
        await invokeApp(h.app, 'PATCH', statusUrl, {
          headers: { cookie: ownerA.cookie, 'x-csrf-token': ownerA.csrfToken },
          body: { status: 'COLLECTED' },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await invokeApp(h.app, 'PATCH', statusUrl, {
          headers: { cookie: opA.cookie, 'x-csrf-token': opA.csrfToken },
          body: { status: 'IN_PROGRESS' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await invokeApp(h.app, 'PATCH', statusUrl, {
          headers: { cookie: ownerA.cookie, 'x-csrf-token': ownerA.csrfToken },
          body: { status: 'IN_PROGRESS' },
        })
      ).status,
    ).toBe(409);
    expect(seenSse).toEqual(['order.updated']);

    const tracked = (
      await invokeApp(
        h.app,
        'GET',
        routePath(ORDER_ROUTES.trackOrder, { trackingToken: rawTokenA }),
      )
    ).json<PublicOrderTrackingDto>();
    expect(tracked.status).toBe('IN_PROGRESS');
    expect(tracked.expiresAt).toBe(ordA1.expiresAt.toISOString());

    h.advanceMs(25 * 3600_000);
    expect(
      (await invokeApp(h.app, 'GET', streamUrl(f1.id), { headers: { cookie: opA.cookie } })).status,
    ).toBe(403);
    unsub();
  });

  it('publishes cross-process file scan updates while SSE subscribed and cleans up on unsubscribe', async () => {
    const h = createDashboardHarness({ pollIntervalMs: 15 });
    const owner = await signInTestUser(h.app, h.sentOtps, 'sse-owner@printdesk.test');
    const shopId = (
      await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
        headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
        body: { name: 'SSE Shop', slug: 'sse-shop' },
      })
    ).json<{ id: string }>().id;

    const { order } = await h.seedOrder({
      shopId,
      orderNumber: 'PD-1001',
      customerName: 'Sita',
      files: [
        {
          assetId: 'as_sse_1',
          filename: 'doc.pdf',
          ext: 'pdf',
          mime: 'application/pdf',
          size: 1024,
        },
      ],
    });

    const received: string[] = [];
    const unsub = h.eventsBroker.subscribe(shopId, (ev) => {
      if (ev.type === 'order.file_updated') received.push(ev.file.scanStatus);
    });
    expect(h.eventsBroker.activeSubscriberCount(shopId)).toBe(1);

    h.advanceMs(200);
    const entry = h.orderStore.orders.find((o) => o.order.id === order.id)!;
    entry.files[0]!.scanStatus = 'CLEAN';
    entry.files[0]!.updatedAt = new Date(Date.UTC(2026, 11, 12, 10, 0, 1));

    await new Promise((r) => setTimeout(r, 60));
    expect(received).toEqual(['CLEAN']);

    unsub();
    expect(h.eventsBroker.activeSubscriberCount(shopId)).toBe(0);
    h.eventsBroker.closeAll();
  });
});
