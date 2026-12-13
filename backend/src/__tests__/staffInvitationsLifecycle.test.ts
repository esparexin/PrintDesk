import { describe, expect, it } from 'vitest';
import {
  SESSION_POLICY,
  SHOP_ROUTES,
  type AcceptInvitationResponse,
  type ShopActivityResponse,
  type ShopDetailDto,
  type StaffInvitationDto,
  type StaffInvitationListResponse,
} from '@printdesk/contracts';
import { createTestHarness, inviteAndAcceptMember, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createDashboardHarness } from './operatorOrderHarness.js';

function pathOf(template: string, params: Record<string, string>): string {
  let out = template;
  for (const [k, v] of Object.entries(params)) out = out.replace(`:${k}`, encodeURIComponent(v));
  return out;
}

async function createShopAsOwner(
  app: Parameters<typeof invokeApp>[0],
  headers: Record<string, string>,
  name: string,
  slug: string,
) {
  const res = await invokeApp(app, 'POST', SHOP_ROUTES.create, {
    headers,
    body: { name, slug },
  });
  return res.json<ShopDetailDto>();
}

function postShopInvite(
  app: Parameters<typeof invokeApp>[0],
  shopId: string,
  headers: Record<string, string>,
  email: string,
  role: 'OWNER' | 'OPERATOR',
) {
  return invokeApp(app, 'POST', pathOf(SHOP_ROUTES.invitations, { shopId }), {
    headers,
    body: { email, role },
  });
}

describe('Phase 10.3 staff invitations, shop lifecycle, and owner activity history', () => {
  it('enforces 24h staff email invitations, recipient binding, single-use accept, revoke, decline, and expiry', async () => {
    const h = createTestHarness();
    const owner = await signInTestUser(h.app, h.sentOtps, 'owner@life.test');
    const invitee = await signInTestUser(h.app, h.sentOtps, 'op1@life.test');
    const wrongUser = await signInTestUser(h.app, h.sentOtps, 'wrong@life.test');
    const ownerHeaders = { cookie: owner.cookie, [SESSION_POLICY.csrfHeaderName]: owner.csrfToken };
    const shop = await createShopAsOwner(h.app, ownerHeaders, 'Studio Alpha', 'studio-alpha');

    const invRes = await postShopInvite(h.app, shop.id, ownerHeaders, 'op1@life.test', 'OPERATOR');
    expect(invRes.status).toBe(201);
    expect(invRes.json<StaffInvitationDto>().status).toBe('PENDING');

    const sent = h.sentInvites.pop();
    const token = new URL(sent?.inviteUrl ?? 'https://x/?invite=').searchParams.get('invite') ?? '';
    expect(sent?.expiresInHours).toBe(24);
    expect(token.length).toBeGreaterThan(15);

    expect(
      (await postShopInvite(h.app, shop.id, ownerHeaders, 'op1@life.test', 'OPERATOR')).status,
    ).toBe(409);

    const wrongAccept = await invokeApp(h.app, 'POST', SHOP_ROUTES.acceptInvitation, {
      headers: { cookie: wrongUser.cookie, [SESSION_POLICY.csrfHeaderName]: wrongUser.csrfToken },
      body: { token },
    });
    expect(wrongAccept.status).toBe(403);

    const myInvites = await invokeApp(h.app, 'GET', SHOP_ROUTES.myInvitations, {
      headers: { cookie: invitee.cookie },
    });
    expect(myInvites.status).toBe(200);
    expect(myInvites.json<StaffInvitationListResponse>().items).toHaveLength(1);

    const opHeaders = {
      cookie: invitee.cookie,
      [SESSION_POLICY.csrfHeaderName]: invitee.csrfToken,
    };
    const acceptRes = await invokeApp(h.app, 'POST', SHOP_ROUTES.acceptInvitation, {
      headers: opHeaders,
      body: { token },
    });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.json<AcceptInvitationResponse>().membership.role).toBe('OPERATOR');

    const replayAccept = await invokeApp(h.app, 'POST', SHOP_ROUTES.acceptInvitation, {
      headers: opHeaders,
      body: { token },
    });
    expect(replayAccept.status).toBe(409);

    expect(
      (await postShopInvite(h.app, shop.id, opHeaders, 'another@life.test', 'OPERATOR')).status,
    ).toBe(403);
    expect(
      (
        await invokeApp(h.app, 'GET', pathOf(SHOP_ROUTES.activity, { shopId: shop.id }), {
          headers: { cookie: invitee.cookie },
        })
      ).status,
    ).toBe(403);

    const revokeInv = (
      await postShopInvite(h.app, shop.id, ownerHeaders, 'revoked@life.test', 'OPERATOR')
    ).json<StaffInvitationDto>();
    const revokeRes = await invokeApp(
      h.app,
      'DELETE',
      pathOf(SHOP_ROUTES.invitation, { shopId: shop.id, invitationId: revokeInv.id }),
      { headers: ownerHeaders },
    );
    expect(revokeRes.status).toBe(200);

    expect(
      (await postShopInvite(h.app, shop.id, ownerHeaders, 'wrong@life.test', 'OWNER')).status,
    ).toBe(409);
    expect(
      (await postShopInvite(h.app, shop.id, ownerHeaders, 'wrong@life.test', 'OPERATOR')).status,
    ).toBe(201);
    const expToken =
      new URL(h.sentInvites.pop()?.inviteUrl ?? 'https://x/?invite=').searchParams.get('invite') ??
      '';
    h.advanceMs(25 * 3_600_000);
    const expiredAccept = await invokeApp(h.app, 'POST', SHOP_ROUTES.acceptInvitation, {
      headers: { cookie: wrongUser.cookie, [SESSION_POLICY.csrfHeaderName]: wrongUser.csrfToken },
      body: { token: expToken },
    });
    expect(expiredAccept.status).toBe(409);

    const listRes = await invokeApp(
      h.app,
      'GET',
      pathOf(SHOP_ROUTES.invitations, { shopId: shop.id }),
      { headers: { cookie: owner.cookie } },
    );
    const statuses = listRes.json<StaffInvitationListResponse>().items.map((i) => i.status);
    expect(statuses).toEqual(expect.arrayContaining(['EXPIRED', 'REVOKED', 'ACCEPTED']));
  });

  it('supports shop archive/restore lifecycle, active member role promotion, and paginated owner activity', async () => {
    const h = createDashboardHarness();
    const owner = await signInTestUser(h.app, h.sentOtps, 'owner@hist.test');
    const op = await signInTestUser(h.app, h.sentOtps, 'op@hist.test');
    const ownerHeaders = { cookie: owner.cookie, [SESSION_POLICY.csrfHeaderName]: owner.csrfToken };
    const shop = await createShopAsOwner(h.app, ownerHeaders, 'Lifecycle Print', 'lifecycle-print');

    await inviteAndAcceptMember({
      app: h.app,
      sentInvites: h.sentInvites,
      owner,
      invitee: { ...op, email: 'op@hist.test' },
      shopId: shop.id,
      role: 'OPERATOR',
    });

    const promoteRes = await invokeApp(
      h.app,
      'POST',
      pathOf(SHOP_ROUTES.members, { shopId: shop.id }),
      { headers: ownerHeaders, body: { email: 'op@hist.test', role: 'OWNER' } },
    );
    expect(promoteRes.status).toBe(409);

    const operatorRoleRes = await invokeApp(
      h.app,
      'POST',
      pathOf(SHOP_ROUTES.members, { shopId: shop.id }),
      { headers: ownerHeaders, body: { email: 'op@hist.test', role: 'OPERATOR' } },
    );
    expect(operatorRoleRes.status).toBe(200);

    await h.seedOrder({
      shopId: shop.id,
      orderNumber: 'PD-1001',
      customerName: 'Asha',
      rawToken: 'b'.repeat(40),
      completedAtMs: Date.UTC(2026, 11, 12, 11, 0, 0),
    });

    const archiveRes = await invokeApp(
      h.app,
      'PATCH',
      pathOf(SHOP_ROUTES.update, { shopId: shop.id }),
      { headers: ownerHeaders, body: { archived: true } },
    );
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.json<ShopDetailDto>().isActive).toBe(false);
    expect(archiveRes.json<ShopDetailDto>().archivedAt).not.toBeNull();

    const blockedEdit = await invokeApp(
      h.app,
      'PATCH',
      pathOf(SHOP_ROUTES.update, { shopId: shop.id }),
      { headers: ownerHeaders, body: { name: 'Renamed While Archived' } },
    );
    expect(blockedEdit.status).toBe(409);

    expect(
      (await postShopInvite(h.app, shop.id, ownerHeaders, 'new@hist.test', 'OPERATOR')).status,
    ).toBe(409);

    const restoreRes = await invokeApp(
      h.app,
      'PATCH',
      pathOf(SHOP_ROUTES.update, { shopId: shop.id }),
      { headers: ownerHeaders, body: { archived: false } },
    );
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.json<ShopDetailDto>().isActive).toBe(true);
    expect(restoreRes.json<ShopDetailDto>().archivedAt).toBeNull();

    const page1 = await invokeApp(
      h.app,
      'GET',
      `${pathOf(SHOP_ROUTES.activity, { shopId: shop.id })}?limit=4`,
      { headers: { cookie: owner.cookie } },
    );
    expect(page1.status).toBe(200);
    const body1 = page1.json<ShopActivityResponse>();
    expect(body1.items).toHaveLength(4);
    expect(body1.nextCursor).not.toBeNull();
    const page2 = await invokeApp(
      h.app,
      'GET',
      `${pathOf(SHOP_ROUTES.activity, { shopId: shop.id })}?limit=10&cursor=${encodeURIComponent(body1.nextCursor ?? '')}`,
      { headers: { cookie: owner.cookie } },
    );
    expect(page2.status).toBe(200);
    expect(page2.json<ShopActivityResponse>().items.length).toBeGreaterThan(0);
  });
});
