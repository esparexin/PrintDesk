import { describe, expect, it } from 'vitest';
import {
  SHOP_ROUTES,
  ShopActivityQuerySchema,
  type ShopActivityResponse,
} from '@printdesk/contracts';
import { buildShopActivityPage } from '../repositories/activityFormat.js';
import { createTestHarness } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createShopWithOperator } from './shopTestHelper.js';

describe('Phase 04 dedicated shop activity filtering and pagination', () => {
  it('filters unified audit + order timelines by category, search, actor, order ref, date range, and cursor', () => {
    const base = Date.parse('2026-12-10T10:00:00.000Z');
    const audits = [
      {
        id: 'a1',
        action: 'SHOP_PROFILE_UPDATED',
        actorEmail: 'owner@print.test',
        targetType: 'SHOP',
        targetId: 's1',
        orderNumber: null,
        createdAt: new Date(base),
      },
      {
        id: 'a2',
        action: 'SHOP_INVITATION_CREATED',
        actorEmail: 'owner@print.test',
        targetType: 'INVITATION',
        targetId: 'i1',
        orderNumber: null,
        createdAt: new Date(base + 1_000),
      },
      {
        id: 'a3',
        action: 'ORDER_FILE_DOWNLOAD_DENIED',
        actorEmail: 'staff@print.test',
        targetType: 'ORDER_FILE',
        targetId: 'f1',
        orderNumber: 'PD-0007',
        createdAt: new Date(base + 2_000),
      },
      {
        id: 'a4',
        action: 'SHOP_LOGO_UPDATED',
        actorEmail: 'owner@print.test',
        targetType: 'SHOP',
        targetId: 's1',
        orderNumber: null,
        createdAt: new Date(base + 86_400_000),
      },
    ];
    const orderEvents = [
      {
        id: 'e1',
        orderId: 'o1',
        orderNumber: 'PD-0007',
        actorType: 'CUSTOMER' as const,
        actorEmail: null,
        fromStatus: null,
        toStatus: 'RECEIVED' as const,
        createdAt: new Date(base + 3_000),
      },
      {
        id: 'e2',
        orderId: 'o1',
        orderNumber: 'PD-0007',
        actorType: 'OPERATOR' as const,
        actorEmail: 'staff@print.test',
        fromStatus: 'RECEIVED' as const,
        toStatus: 'READY_FOR_PICKUP' as const,
        createdAt: new Date(base + 4_000),
      },
    ];

    const downloads = buildShopActivityPage({
      audits,
      orderEvents,
      query: ShopActivityQuerySchema.parse({ category: 'DOWNLOADS' }),
    });
    expect(downloads.items.map((i) => i.action)).toEqual(['ORDER_FILE_DOWNLOAD_DENIED']);
    expect(downloads.items[0]?.category).toBe('DOWNLOADS');
    expect(downloads.items[0]?.orderNumber).toBe('PD-0007');

    const byCustomer = buildShopActivityPage({
      audits,
      orderEvents,
      query: ShopActivityQuerySchema.parse({ performedBy: 'customer' }),
    });
    expect(byCustomer.items.map((i) => i.id)).toEqual(['order:e1']);

    const byOrderRef = buildShopActivityPage({
      audits,
      orderEvents,
      query: ShopActivityQuerySchema.parse({ orderNumber: 'PD-0007', limit: 2 }),
    });
    expect(byOrderRef.items.map((i) => i.id)).toEqual(['order:e2', 'order:e1']);
    expect(byOrderRef.nextCursor).toBeTruthy();

    const page2 = buildShopActivityPage({
      audits,
      orderEvents,
      query: ShopActivityQuerySchema.parse({
        orderNumber: 'PD-0007',
        limit: 2,
        cursor: byOrderRef.nextCursor ?? undefined,
      }),
    });
    expect(page2.items.map((i) => i.action)).toEqual(['ORDER_FILE_DOWNLOAD_DENIED']);
    expect(page2.nextCursor).toBeNull();

    const byDateAndSearch = buildShopActivityPage({
      audits,
      orderEvents,
      query: ShopActivityQuerySchema.parse({
        from: '2026-12-11',
        to: '2026-12-11',
        q: 'logo',
      }),
    });
    expect(byDateAndSearch.items.map((i) => i.action)).toEqual(['SHOP_LOGO_UPDATED']);
  });

  it('enforces OWNER role, validates inverted dates, and applies HTTP query filters', async () => {
    const h = createTestHarness();
    const { owner, op, shopId } = await createShopWithOperator(h, 'act', 'activity-studio');

    await invokeApp(h.app, 'PATCH', SHOP_ROUTES.profile.replace(':shopId', shopId), {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { contactPhone: '+91 9000011111' },
    });

    const endpoint = SHOP_ROUTES.activity.replace(':shopId', shopId);
    const forbidden = await invokeApp(h.app, 'GET', endpoint, {
      headers: { cookie: op.cookie },
    });
    expect(forbidden.status).toBe(403);

    const badDate = await invokeApp(h.app, 'GET', `${endpoint}?from=2026-12-12&to=2026-12-10`, {
      headers: { cookie: owner.cookie },
    });
    expect(badDate.status).toBe(400);

    const staffFiltered = await invokeApp(h.app, 'GET', `${endpoint}?category=STAFF`, {
      headers: { cookie: owner.cookie },
    });
    expect(staffFiltered.status).toBe(200);
    const staffData = staffFiltered.json<ShopActivityResponse>();
    expect(staffData.items.every((item) => item.category === 'STAFF')).toBe(true);
    expect(staffData.items.some((item) => item.action === 'SHOP_INVITATION_ACCEPTED')).toBe(true);

    const searchFiltered = await invokeApp(h.app, 'GET', `${endpoint}?q=profile`, {
      headers: { cookie: owner.cookie },
    });
    expect(searchFiltered.status).toBe(200);
    expect(searchFiltered.json<ShopActivityResponse>().items.map((i) => i.action)).toEqual([
      'SHOP_PROFILE_UPDATED',
    ]);
  });
});
