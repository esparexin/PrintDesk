import { buildOrderAssetKey } from '@printdesk/server-core';
import { describe, expect, it } from 'vitest';
import {
  AUTH_ROUTES,
  ORDER_ROUTES,
  REDACTED_CUSTOMER_NAME,
  SHOP_ROUTES,
  type AuthSessionResponse,
  type PublicOrderTrackingDto,
} from '@printdesk/contracts';
import { signInTestUser } from './authHarness.js';
import { fillRouteParams, invokeApp } from './httpHelper.js';
import { createDashboardHarness } from './operatorOrderHarness.js';

async function setupShopWithOperator(
  h: ReturnType<typeof createDashboardHarness>,
  ownerEmail: string,
  staffEmail: string,
) {
  const owner = await signInTestUser(h.app, h.sentOtps, ownerEmail);
  const staff = await signInTestUser(h.app, h.sentOtps, staffEmail);
  const res = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
    headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
    body: { name: 'Erase Shop', slug: 'erase-shop' },
  });
  const shopId = res.json<{ id: string }>().id;
  await h.shopRepos.upsertMembership({ shopId, userId: staff.session.user!.id, role: 'OPERATOR' });
  return { owner, staff, shopId };
}

describe('Phase 04 customer pre-expiry deletion and self-service account erasure', () => {
  it('immediately revokes access, purges S3, and scrubs PII on customer pre-expiry delete', async () => {
    const h = createDashboardHarness();
    const owner = await signInTestUser(h.app, h.sentOtps, 'purge-owner@printdesk.test');
    const shopId = (
      await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
        headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
        body: { name: 'Purge Shop', slug: 'purge-shop' },
      })
    ).json<{ id: string }>().id;

    const trackToken = 'p'.repeat(40);
    const seeded = await h.seedOrder({
      shopId,
      orderNumber: 'PD-4001',
      customerName: 'Asha',
      rawToken: trackToken,
      downloadAuthorized: true,
      files: [
        {
          assetId: 'as_purge',
          filename: 'aadhaar-scan.pdf',
          ext: 'pdf',
          mime: 'application/pdf',
          size: 16,
        },
      ],
    });
    const file = seeded.files[0]!;
    const key = buildOrderAssetKey(
      h.rootPrefix,
      shopId,
      seeded.order.id,
      'originals',
      file.assetId,
    );
    await h.orderStore.persistence.orders.updateFileScanOutcome({
      fileId: file.id,
      shopId,
      scanStatus: 'VALIDATED',
      stage: 'originals',
      storageKey: key,
      stagingKey: null,
    });
    h.storedBytes.set(key, { bytes: Buffer.from('%PDF-purge-test'), mime: 'application/pdf' });

    const delRes = await invokeApp(
      h.app,
      'DELETE',
      fillRouteParams(ORDER_ROUTES.deleteTrackingOrderFiles, { trackingToken: trackToken }),
    );
    expect(delRes.status).toBe(200);
    const tracked = delRes.json<PublicOrderTrackingDto>();
    expect(tracked.downloadAuthorized).toBe(false);
    expect(tracked.files[0]?.originalFilename).toBe('removed.pdf');
    expect(h.storedBytes.has(key)).toBe(false);
    expect(h.orderStore.orders[0]?.order.customerName).toBe(REDACTED_CUSTOMER_NAME);
    expect(h.orderStore.orders[0]?.order.printInstructions).toBe('');

    const dlPath = fillRouteParams(ORDER_ROUTES.orderFileDownload, {
      shopId,
      orderId: seeded.order.id,
      fileId: file.id,
    });
    expect(
      (await invokeApp(h.app, 'GET', dlPath, { headers: { cookie: owner.cookie } })).status,
    ).toBe(403);
    const secondDel = await invokeApp(
      h.app,
      'DELETE',
      fillRouteParams(ORDER_ROUTES.deleteTrackingOrderFiles, { trackingToken: trackToken }),
    );
    expect(secondDel.status).toBe(409);
    expect(h.authStore.audits.some((a) => a.action === 'ORDER_FILES_DELETED_BY_CUSTOMER')).toBe(
      true,
    );
  });

  it('blocks active shop owners from self-deletion and anonymizes departing staff accounts', async () => {
    const h = createDashboardHarness();
    const { owner, staff } = await setupShopWithOperator(
      h,
      'erase-owner@printdesk.test',
      'erase-staff@printdesk.test',
    );

    // Active owner cannot delete user account while owning an active shop
    const blockedOwnerDel = await invokeApp(h.app, 'DELETE', AUTH_ROUTES.deleteAccount, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { confirmEmail: 'erase-owner@printdesk.test' },
    });
    expect(blockedOwnerDel.status).toBe(409);

    // Mismatched confirmation email is rejected
    const mismatchDel = await invokeApp(h.app, 'DELETE', AUTH_ROUTES.deleteAccount, {
      headers: { cookie: staff.cookie, 'x-csrf-token': staff.csrfToken },
      body: { confirmEmail: 'wrong@printdesk.test' },
    });
    expect(mismatchDel.status).toBe(400);

    const staffDel = await invokeApp(h.app, 'DELETE', AUTH_ROUTES.deleteAccount, {
      headers: { cookie: staff.cookie, 'x-csrf-token': staff.csrfToken },
      body: { confirmEmail: 'erase-staff@printdesk.test' },
    });
    expect(staffDel.status).toBe(200);
    expect(staffDel.json<{ deleted: true }>()).toEqual({ deleted: true });

    const meAfter = await invokeApp(h.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: staff.cookie },
    });
    expect(meAfter.json<AuthSessionResponse>().authenticated).toBe(false);
    const oldUser = h.authStore.users.get(staff.session.user!.id)!;
    expect(oldUser.isActive).toBe(false);
    expect(oldUser.email).toContain('@deleted.printdesk.invalid');
    expect(h.authStore.audits.some((a) => a.action === 'AUTH_ACCOUNT_DELETED')).toBe(true);
  });
});
