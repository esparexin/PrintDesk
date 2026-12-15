import { describe, expect, it } from 'vitest';
import {
  ORDER_ROUTES,
  SHOP_ROUTES,
  type OperatorOrderSseEvent,
  type PublicOrderTrackingDto,
} from '@printdesk/contracts';
import { buildOrderAssetKey } from '@printdesk/server-core';
import { inviteAndAcceptMember, signInTestUser } from './authHarness.js';
import { fillRouteParams, invokeApp } from './httpHelper.js';
import { createDashboardHarness } from './operatorOrderHarness.js';

describe('Customer-authorized file download enforcement & audit trail', () => {
  it('enforces consent, RBAC, expiry, scan gating, sanitization, revocation, and audit logs', async () => {
    const h = createDashboardHarness();
    const owner = await signInTestUser(h.app, h.sentOtps, 'dl-owner@printdesk.test');
    const operator = await signInTestUser(h.app, h.sentOtps, 'dl-op@printdesk.test');
    const outsider = await signInTestUser(h.app, h.sentOtps, 'dl-other@printdesk.test');

    const shopId = (
      await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
        headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
        body: { name: 'Consent Shop', slug: 'consent-shop' },
      })
    ).json<{ id: string }>().id;
    const otherShopId = (
      await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
        headers: { cookie: outsider.cookie, 'x-csrf-token': outsider.csrfToken },
        body: { name: 'Other Shop', slug: 'other-shop' },
      })
    ).json<{ id: string }>().id;
    await inviteAndAcceptMember({
      app: h.app,
      sentInvites: h.sentInvites,
      owner,
      invitee: { ...operator, email: 'dl-op@printdesk.test' },
      shopId,
      role: 'OPERATOR',
    });

    const trackToken = 'd'.repeat(40);
    const seeded = await h.seedOrder({
      shopId,
      orderNumber: 'PD-2001',
      customerName: 'Meera',
      rawToken: trackToken,
      files: [
        {
          assetId: 'as_safe',
          filename: 'application.pdf',
          ext: 'pdf',
          mime: 'application/pdf',
          size: 16,
        },
        {
          assetId: 'as_trav',
          filename: '..secret; "doc".pdf',
          ext: 'pdf',
          mime: 'application/pdf',
          size: 12,
        },
        {
          assetId: 'as_pending',
          filename: 'wait.jpg',
          ext: 'jpg',
          mime: 'image/jpeg',
          size: 10,
        },
      ],
    });
    for (const [f, content] of [
      [seeded.files[0]!, '%PDF-original-ok'],
      [seeded.files[1]!, '%PDF-trav-ok'],
    ] as const) {
      const key = buildOrderAssetKey(h.rootPrefix, shopId, seeded.order.id, 'originals', f.assetId);
      await h.orderStore.persistence.orders.updateFileScanOutcome({
        fileId: f.id,
        shopId,
        scanStatus: 'VALIDATED',
        stage: 'originals',
        storageKey: key,
        stagingKey: null,
      });
      h.storedBytes.set(key, { bytes: Buffer.from(content), mime: 'application/pdf' });
    }

    const dlPath = (fileId: string, sid = shopId) =>
      fillRouteParams(ORDER_ROUTES.orderFileDownload, {
        shopId: sid,
        orderId: seeded.order.id,
        fileId,
      });
    const streamPath = fillRouteParams(ORDER_ROUTES.orderFileStream, {
      shopId,
      orderId: seeded.order.id,
      fileId: seeded.files[0]!.id,
    });
    const getStatus = async (path: string, cookie: string, expected: number) =>
      expect((await invokeApp(h.app, 'GET', path, { headers: { cookie } })).status).toBe(expected);
    const patchConsent = (downloadAuthorized: boolean, token = trackToken) =>
      invokeApp(
        h.app,
        'PATCH',
        fillRouteParams(ORDER_ROUTES.updateTrackingDownloadConsent, { trackingToken: token }),
        { body: { downloadAuthorized } },
      );

    // Legacy/unconsented: download 403, preview 200, invalid token 404
    await getStatus(dlPath(seeded.files[0]!.id), owner.cookie, 403);
    await getStatus(streamPath, owner.cookie, 200);
    expect((await patchConsent(true, 'short')).status).toBe(404);

    // Grant consent -> emits SSE & authorizes OWNER + OPERATOR
    const events: OperatorOrderSseEvent[] = [];
    const unsubscribe = h.eventsBroker.subscribe(shopId, (ev) => events.push(ev));
    const grantRes = await patchConsent(true);
    expect(grantRes.status).toBe(200);
    expect(grantRes.json<PublicOrderTrackingDto>().downloadAuthorized).toBe(true);
    expect(events.some((ev) => ev.type === 'order.updated' && ev.order.downloadAuthorized)).toBe(
      true,
    );
    unsubscribe();

    const ownerDl = await invokeApp(h.app, 'GET', dlPath(seeded.files[0]!.id), {
      headers: { cookie: owner.cookie },
    });
    expect(ownerDl.status).toBe(200);
    expect(String(ownerDl.headers['content-disposition'])).toContain(
      'attachment; filename="application.pdf"',
    );
    expect(ownerDl.headers['x-content-type-options']).toBe('nosniff');
    expect(ownerDl.rawBody().toString('utf8')).toBe('%PDF-original-ok');

    const opDl = await invokeApp(h.app, 'GET', dlPath(seeded.files[1]!.id), {
      headers: { cookie: operator.cookie },
    });
    expect(opDl.status).toBe(200);
    expect(String(opDl.headers['content-disposition'])).toContain('secret_ _doc_.pdf');

    // Removed operator & unauthorized matrix checks
    const opMember = (await h.shopRepos.listMembersByShopId(shopId)).find(
      (m) => m.role === 'OPERATOR',
    )!;
    const delRes = await invokeApp(
      h.app,
      'DELETE',
      fillRouteParams(SHOP_ROUTES.member, { shopId, memberId: opMember.memberId }),
      { headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken } },
    );
    expect(delRes.status).toBe(200);
    for (const [path, cookie, expected] of [
      [dlPath(seeded.files[2]!.id), owner.cookie, 403],
      [dlPath('missing_file'), owner.cookie, 404],
      [dlPath(seeded.files[0]!.id, otherShopId), outsider.cookie, 404],
      [dlPath(seeded.files[0]!.id), operator.cookie, 403],
    ] as const) {
      await getStatus(path, cookie, expected);
    }

    // Direct browser tab navigation to stream endpoint is blocked
    const directNav = await invokeApp(h.app, 'GET', streamPath, {
      headers: { cookie: owner.cookie, 'sec-fetch-mode': 'navigate' },
    });
    expect(directNav.status).toBe(403);

    // Byte-range continuation serves 206 without spamming duplicate stream audit rows
    const rangeCont = await invokeApp(h.app, 'GET', streamPath, {
      headers: { cookie: owner.cookie, range: 'bytes=4-7' },
    });
    expect(rangeCont.status).toBe(206);

    // Revoke consent -> download 403 while preview stays 200; expire -> 403 & consent 409
    expect((await patchConsent(false)).status).toBe(200);
    await getStatus(dlPath(seeded.files[0]!.id), owner.cookie, 403);
    await getStatus(streamPath, owner.cookie, 200);
    await patchConsent(true);
    h.advanceMs(25 * 3600_000);
    await getStatus(dlPath(seeded.files[0]!.id), owner.cookie, 403);
    await getStatus(streamPath, owner.cookie, 403);
    expect((await patchConsent(false)).status).toBe(409);

    await new Promise((r) => setImmediate(r));
    const actions = h.authStore.audits.map((a) => a.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'ORDER_DOWNLOAD_CONSENT_GRANTED',
        'ORDER_DOWNLOAD_CONSENT_REVOKED',
        'ORDER_FILE_DOWNLOAD_AUTHORIZED',
        'ORDER_FILE_DOWNLOAD_DENIED',
        'ORDER_FILE_DOWNLOAD_STREAM_COMPLETED',
        'ORDER_FILE_STREAM_OPENED',
        'ORDER_FILE_STREAM_DENIED',
      ]),
    );
    expect(actions.filter((a) => a === 'ORDER_FILE_STREAM_OPENED')).toHaveLength(2);
    const serializedAudits = JSON.stringify(h.authStore.audits);
    expect(serializedAudits).not.toContain('application.pdf');
    expect(serializedAudits).not.toContain(trackToken);
    expect(serializedAudits).not.toContain('%PDF-original-ok');
  });
});
