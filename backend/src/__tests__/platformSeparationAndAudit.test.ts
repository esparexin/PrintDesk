import {
  ADMIN_ROUTES,
  PLATFORM_RBAC_ROUTES,
  SHOP_ROUTES,
  type AdminActivityResponse,
  type AdminOwnerListResponse,
  type PlatformRoleDto,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { createTestHarness, inviteAndAcceptMember, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

const FOUNDER = 'founder@palnadu.dev';

describe('Platform RBAC vs Shop Owner strict separation and accurate audit attribution', () => {
  it('enforces strict Shop Owner vs Platform RBAC separation, closes cross-boundary suspension, and records accurate actorRole audits', async () => {
    const h = createTestHarness({ superAdminEmails: [FOUNDER] });
    const founder = await signInTestUser(h.app, h.sentOtps, FOUNDER);
    const founderHdrs = { cookie: founder.cookie, 'x-csrf-token': founder.csrfToken };

    const owner = await signInTestUser(h.app, h.sentOtps, 'owner@shop.test');
    const op = await signInTestUser(h.app, h.sentOtps, 'op@shop.test');
    const shopRes = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { name: 'Alpha Print', slug: 'alpha-print' },
    });
    const shopId = shopRes.json<{ id: string }>().id;
    await inviteAndAcceptMember({
      app: h.app,
      sentInvites: h.sentInvites,
      owner: { cookie: owner.cookie, csrfToken: owner.csrfToken },
      invitee: { cookie: op.cookie, csrfToken: op.csrfToken, email: 'op@shop.test' },
      shopId,
    });

    const shopModRole = (
      await invokeApp(h.app, 'POST', PLATFORM_RBAC_ROUTES.platformRoles, {
        headers: founderHdrs,
        body: {
          key: 'SHOP_MOD',
          name: 'Shop Moderator',
          permissions: [
            'platform.dashboard.view',
            'platform.shops.view',
            'platform.shops.manage_status',
          ],
        },
      })
    ).json<PlatformRoleDto>();

    await invokeApp(h.app, 'POST', PLATFORM_RBAC_ROUTES.platformStaff, {
      headers: founderHdrs,
      body: { email: 'mod@palnadu.dev', roleId: shopModRole.id },
    });
    const mod = await signInTestUser(h.app, h.sentOtps, 'mod@palnadu.dev');
    const modHdrs = { cookie: mod.cookie, 'x-csrf-token': mod.csrfToken };

    // Shop owner and operator cannot be onboarded to platform team
    expect(
      (
        await invokeApp(h.app, 'POST', PLATFORM_RBAC_ROUTES.platformStaff, {
          headers: founderHdrs,
          body: { email: 'owner@shop.test', roleId: shopModRole.id },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await invokeApp(h.app, 'POST', PLATFORM_RBAC_ROUTES.platformStaff, {
          headers: founderHdrs,
          body: { email: 'op@shop.test', roleId: shopModRole.id },
        })
      ).status,
    ).toBe(409);

    // Platform admin cannot create a shop or be invited as shop staff
    expect(
      (
        await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
          headers: modHdrs,
          body: { name: 'Forbidden Shop', slug: 'forbidden-shop' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await invokeApp(h.app, 'POST', SHOP_ROUTES.invitations.replace(':shopId', shopId), {
          headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
          body: { email: 'mod@palnadu.dev', role: 'OPERATOR' },
        })
      ).status,
    ).toBe(409);

    // Cross-boundary suspension guard
    expect(
      (
        await invokeApp(h.app, 'PATCH', ADMIN_ROUTES.shopStatus.replace(':shopId', shopId), {
          headers: modHdrs,
          body: { isActive: false, ownerActive: false },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await invokeApp(h.app, 'PATCH', ADMIN_ROUTES.shopStatus.replace(':shopId', shopId), {
          headers: modHdrs,
          body: { isActive: false },
        })
      ).status,
    ).toBe(200);

    // Shop Owners endpoint lists ONLY owners
    const ownersRes = await invokeApp(h.app, 'GET', PLATFORM_RBAC_ROUTES.owners, {
      headers: { cookie: founder.cookie },
    });
    expect(ownersRes.status).toBe(200);
    expect(ownersRes.json<AdminOwnerListResponse>().items.map((o) => o.email)).toEqual([
      'owner@shop.test',
    ]);

    // Custom role audit log records real actorRole ('SHOP_MOD')
    const actRes = await invokeApp(h.app, 'GET', ADMIN_ROUTES.activity, {
      headers: { cookie: founder.cookie },
    });
    expect(actRes.status).toBe(200);
    const modAudit = h.store.audits.find((a) => a.action === 'ADMIN_SHOP_STATUS_UPDATED');
    expect(modAudit?.actorRole).toBe('SHOP_MOD');
    expect(modAudit?.actorScope).toBe('PLATFORM');
    expect(actRes.json<AdminActivityResponse>().items.map((i) => i.action)).toContain(
      'ADMIN_SHOP_STATUS_UPDATED',
    );
  });
});
