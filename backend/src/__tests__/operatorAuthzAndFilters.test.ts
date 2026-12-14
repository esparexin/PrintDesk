import { describe, expect, it } from 'vitest';
import type { Express } from 'express';
import {
  ORDER_ROUTES,
  SHOP_ROUTES,
  type OperatorOrderListResponse,
  type ShopDetailDto,
} from '@printdesk/contracts';
import { createTestHarness, inviteAndAcceptMember, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createDashboardHarness } from './operatorOrderHarness.js';

const forShop = (template: string, shopId: string) => template.replace(':shopId', shopId);

async function setupShop(
  app: Express,
  user: { cookie: string; csrfToken: string },
  name: string,
  slug: string,
): Promise<string> {
  const res = await invokeApp(app, 'POST', SHOP_ROUTES.create, {
    headers: { cookie: user.cookie, 'x-csrf-token': user.csrfToken },
    body: { name, slug },
  });
  return res.json<{ id: string }>().id;
}

describe('Phase 05 backend capability enforcement, data redaction, and expired queue filtering', () => {
  it('enforces capability boundaries and redacts staff roster and active subscription details from OPERATOR', async () => {
    const h = createTestHarness();
    const owner = await signInTestUser(h.app, h.sentOtps, 'owner-cap@printdesk.test');
    const op = await signInTestUser(h.app, h.sentOtps, 'op-cap@printdesk.test');
    const shopId = await setupShop(h.app, owner, 'Cap Shop', 'cap-shop');

    await inviteAndAcceptMember({
      app: h.app,
      sentInvites: h.sentInvites,
      owner,
      invitee: { ...op, email: 'op-cap@printdesk.test' },
      shopId,
      role: 'OPERATOR',
    });

    const ownerDetail = (
      await invokeApp(h.app, 'GET', forShop(SHOP_ROUTES.detail, shopId), {
        headers: { cookie: owner.cookie },
      })
    ).json<ShopDetailDto>();
    expect(ownerDetail.members).toHaveLength(2);
    expect(ownerDetail.subscription?.status).toBe('TRIAL');

    const opDetailRes = await invokeApp(h.app, 'GET', forShop(SHOP_ROUTES.detail, shopId), {
      headers: { cookie: op.cookie },
    });
    expect(opDetailRes.status).toBe(200);
    const opDetail = opDetailRes.json<ShopDetailDto>();
    expect(opDetail.myRole).toBe('OPERATOR');
    expect(opDetail.members).toEqual([]);
    expect(opDetail.subscription).toBeUndefined();

    // OPERATOR cannot hit owner capability endpoints
    expect(
      (
        await invokeApp(h.app, 'PATCH', forShop(SHOP_ROUTES.update, shopId), {
          headers: { cookie: op.cookie, 'x-csrf-token': op.csrfToken },
          body: { name: 'Hacked' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await invokeApp(h.app, 'GET', forShop(SHOP_ROUTES.invitations, shopId), {
          headers: { cookie: op.cookie },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await invokeApp(h.app, 'GET', forShop(SHOP_ROUTES.activity, shopId), {
          headers: { cookie: op.cookie },
        })
      ).status,
    ).toBe(403);

    // After trial expiry, OPERATOR receives EXPIRED summary warning while owner billing stays gated
    h.advanceMs(31 * 86_400_000);
    const reauthedOp = await signInTestUser(h.app, h.sentOtps, 'op-cap@printdesk.test');
    const opExpiredRes = await invokeApp(h.app, 'GET', forShop(SHOP_ROUTES.detail, shopId), {
      headers: { cookie: reauthedOp.cookie },
    });
    expect(opExpiredRes.status).toBe(200);
    const opExpiredDetail = opExpiredRes.json<ShopDetailDto>();
    expect(opExpiredDetail.subscription?.status).toBe('EXPIRED');
    expect(opExpiredDetail.subscription?.acceptingOrders).toBe(false);
  });

  it('filters active RECEIVED requests separately from dedicated EXPIRED requests', async () => {
    const h = createDashboardHarness();
    const owner = await signInTestUser(h.app, h.sentOtps, 'filter-owner@printdesk.test');
    const shopId = await setupShop(h.app, owner, 'Filter Shop', 'filter-shop');

    const baseMs = Date.UTC(2026, 11, 12, 10, 0, 0);
    await h.seedOrder({
      shopId,
      orderNumber: 'PD-1001',
      customerName: 'Expired Customer',
      completedAtMs: baseMs,
    });
    h.advanceMs(25 * 3600_000);
    await h.seedOrder({
      shopId,
      orderNumber: 'PD-1002',
      customerName: 'Active Customer',
      completedAtMs: baseMs + 25 * 3600_000,
    });

    const listPath = forShop(ORDER_ROUTES.listOrders, shopId);
    const receivedOnly = (
      await invokeApp(h.app, 'GET', `${listPath}?status=RECEIVED&expired=exclude`, {
        headers: { cookie: owner.cookie },
      })
    ).json<OperatorOrderListResponse>();
    expect(receivedOnly.items.map((o) => o.orderNumber)).toEqual(['PD-1002']);

    const expiredOnly = (
      await invokeApp(h.app, 'GET', `${listPath}?expired=only`, {
        headers: { cookie: owner.cookie },
      })
    ).json<OperatorOrderListResponse>();
    expect(expiredOnly.items.map((o) => o.orderNumber)).toEqual(['PD-1001']);

    const invalidQuery = await invokeApp(h.app, 'GET', `${listPath}?expired=bogus`, {
      headers: { cookie: owner.cookie },
    });
    expect(invalidQuery.status).toBe(400);
  });
});
