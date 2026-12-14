import {
  SHOP_ROUTES,
  type CreateOrderResponse,
  type InitUploadSessionResponse,
  type PublicOrderTrackingDto,
  type PublicShopDto,
  type ShopDetailDto,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { patchOwnerSubscription, postOperatorInvite } from './adminTestHelper.js';
import { createTestHarness, inviteAndAcceptMember, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createOrderTestHarness, MAGIC_HEADERS, makeSingleFileInitBody } from './orderHarness.js';

const SUPER_ADMIN_EMAIL = 'founder@palnadu.dev';

describe('Phase 10.4B configurable staff quotas and expired subscription order gating', () => {
  it('enforces configurable staff limits and expired subscription invitation blocks', async () => {
    const h = createTestHarness({ superAdminEmails: [SUPER_ADMIN_EMAIL] });
    const admin = await signInTestUser(h.app, h.sentOtps, SUPER_ADMIN_EMAIL);
    const owner = await signInTestUser(h.app, h.sentOtps, 'owner@printshop.test');
    const shopRes = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { name: 'Staff Quota Shop', slug: 'staff-quota-shop' },
    });
    expect(shopRes.status).toBe(201);
    const shop = shopRes.json<{ id: string }>();

    const setLimit1 = await patchOwnerSubscription(h.app, admin, owner.session.user!.id, {
      maxStaffPerOwner: 1,
    });
    expect(setLimit1.status).toBe(200);

    const op1 = await signInTestUser(h.app, h.sentOtps, 'op1@printshop.test');
    await inviteAndAcceptMember({
      app: h.app,
      sentInvites: h.sentInvites,
      owner: { cookie: owner.cookie, csrfToken: owner.csrfToken },
      invitee: { cookie: op1.cookie, csrfToken: op1.csrfToken, email: 'op1@printshop.test' },
      shopId: shop.id,
    });

    const overLimit = await postOperatorInvite(h.app, owner, shop.id, 'op2@printshop.test');
    expect(overLimit.status).toBe(409);

    const setLimit2 = await patchOwnerSubscription(h.app, admin, owner.session.user!.id, {
      maxStaffPerOwner: 2,
    });
    expect(setLimit2.status).toBe(200);

    const withinNewLimit = await postOperatorInvite(h.app, owner, shop.id, 'op2@printshop.test');
    expect(withinNewLimit.status).toBe(201);

    h.advanceMs(31 * 86_400_000);
    const reauthedOwner = await signInTestUser(h.app, h.sentOtps, 'owner@printshop.test');
    const detailAfterExpiry = await invokeApp(
      h.app,
      'GET',
      SHOP_ROUTES.detail.replace(':shopId', shop.id),
      { headers: { cookie: reauthedOwner.cookie } },
    );
    expect(detailAfterExpiry.status).toBe(200);
    expect(detailAfterExpiry.json<ShopDetailDto>().subscription).toMatchObject({
      status: 'EXPIRED',
      acceptingOrders: false,
      maxStaffPerOwner: 2,
    });

    const publicExpired = await invokeApp(
      h.app,
      'GET',
      SHOP_ROUTES.publicBySlug.replace(':shopSlug', 'staff-quota-shop'),
    );
    expect(publicExpired.status).toBe(200);
    const expiredPublicBody = publicExpired.json<PublicShopDto>();
    expect(expiredPublicBody).toEqual({
      name: 'Staff Quota Shop',
      slug: 'staff-quota-shop',
      isActive: true,
      acceptingOrders: false,
    });
    expect(expiredPublicBody).not.toHaveProperty('trialEndsAt');

    const expiredInvite = await postOperatorInvite(
      h.app,
      reauthedOwner,
      shop.id,
      'op3@printshop.test',
    );
    expect(expiredInvite.status).toBe(403);
  });

  it('blocks new uploads/orders after trial expiry while letting existing committed orders finish tracking', async () => {
    const h = createOrderTestHarness();
    await h.createShop('Trial Xerox', 'trial-xerox');

    const initBefore = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/trial-xerox/uploads/init',
      { body: makeSingleFileInitBody('idem_active_init_0001') },
    );
    expect(initBefore.status).toBe(200);
    const session = initBefore.json<InitUploadSessionResponse>();
    h.putMockUploadFromUrl(session.grants[0]!.uploadUrl, MAGIC_HEADERS.pdf, 1024, '1');

    const orderBefore = await invokeApp(h.app, 'POST', '/api/v1/public/shops/trial-xerox/orders', {
      body: { uploadSessionId: session.uploadSessionId, idempotencyKey: 'idem_active_order_0001' },
    });
    expect(orderBefore.status).toBe(201);
    const created = orderBefore.json<CreateOrderResponse>();

    const uncommittedInit = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/trial-xerox/uploads/init',
      { body: makeSingleFileInitBody('idem_pending_init_0002') },
    );
    expect(uncommittedInit.status).toBe(200);
    const pendingSession = uncommittedInit.json<InitUploadSessionResponse>();
    h.putMockUploadFromUrl(pendingSession.grants[0]!.uploadUrl, MAGIC_HEADERS.pdf, 1024, '2');

    h.advanceMs(31 * 86_400_000);

    const blockedInit = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/trial-xerox/uploads/init',
      { body: makeSingleFileInitBody('idem_expired_init_0003') },
    );
    expect(blockedInit.status).toBe(403);

    const blockedCommit = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/trial-xerox/orders',
      {
        body: {
          uploadSessionId: pendingSession.uploadSessionId,
          idempotencyKey: 'idem_expired_order_0002',
        },
      },
    );
    expect(blockedCommit.status).toBe(403);

    const recovered = await invokeApp(h.app, 'POST', '/api/v1/public/shops/trial-xerox/orders', {
      body: { uploadSessionId: session.uploadSessionId, idempotencyKey: 'idem_active_order_0001' },
    });
    expect(recovered.status).toBe(201);

    const tracked = await invokeApp(h.app, 'GET', `/api/v1/public/orders/${created.trackingToken}`);
    expect(tracked.status).toBe(200);
    expect(tracked.json<PublicOrderTrackingDto>().orderNumber).toBe('PD-1001');
  });
});
