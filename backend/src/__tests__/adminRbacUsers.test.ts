import {
  ADMIN_ROUTES,
  SHOP_ROUTES,
  type AdminActivityResponse,
  type AdminUserListResponse,
  type AdminUserRowDto,
  type AuthSessionResponse,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { postOperatorInvite } from './adminTestHelper.js';
import { createTestHarness, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

const ENV_SUPER_ADMIN = 'founder@palnadu.dev';

function patchUserRole(
  app: ReturnType<typeof createTestHarness>['app'],
  actor: { cookie: string; csrfToken: string },
  userId: string,
  adminRole: string | null,
) {
  return invokeApp(app, 'PATCH', ADMIN_ROUTES.userRole.replace(':userId', userId), {
    headers: { cookie: actor.cookie, 'x-csrf-token': actor.csrfToken },
    body: { adminRole },
  });
}

function patchUserStatus(
  app: ReturnType<typeof createTestHarness>['app'],
  actor: { cookie: string; csrfToken: string },
  userId: string,
  isActive: boolean,
) {
  return invokeApp(app, 'PATCH', ADMIN_ROUTES.userStatus.replace(':userId', userId), {
    headers: { cookie: actor.cookie, 'x-csrf-token': actor.csrfToken },
    body: { isActive },
  });
}

describe('Admin RBAC roles, capabilities, and user directory', () => {
  it('lists and filters users across roles and enforces capability-based admin access', async () => {
    const h = createTestHarness({ superAdminEmails: [ENV_SUPER_ADMIN] });
    const superAdmin = await signInTestUser(h.app, h.sentOtps, ENV_SUPER_ADMIN);
    const owner = await signInTestUser(h.app, h.sentOtps, 'owner@shop.test');
    const operator = await signInTestUser(h.app, h.sentOtps, 'op@shop.test');
    const supportUser = await signInTestUser(h.app, h.sentOtps, 'support@palnadu.dev');
    const auditorUser = await signInTestUser(h.app, h.sentOtps, 'auditor@palnadu.dev');

    const shopRes = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { name: 'RBAC Shop', slug: 'rbac-shop' },
    });
    expect(shopRes.status).toBe(201);
    const shopId = shopRes.json<{ id: string }>().id;

    const invRes = await postOperatorInvite(h.app, owner, shopId, 'op@shop.test');
    expect(invRes.status).toBe(201);
    const invId = invRes.json<{ id: string }>().id;
    const acceptRes = await invokeApp(h.app, 'POST', SHOP_ROUTES.acceptInvitation, {
      headers: { cookie: operator.cookie, 'x-csrf-token': operator.csrfToken },
      body: { invitationId: invId },
    });
    expect(acceptRes.status).toBe(200);

    // Assign SUPPORT_ADMIN and AUDITOR via Super Admin
    const assignSupport = await patchUserRole(
      h.app,
      superAdmin,
      supportUser.session.user!.id,
      'SUPPORT_ADMIN',
    );
    expect(assignSupport.status).toBe(200);
    expect(assignSupport.json<AdminUserRowDto>().adminRole).toBe('SUPPORT_ADMIN');

    const assignAuditor = await patchUserRole(
      h.app,
      superAdmin,
      auditorUser.session.user!.id,
      'AUDITOR',
    );
    expect(assignAuditor.status).toBe(200);

    // Session reflects assigned adminRole immediately without re-login
    const supportMe = await invokeApp(h.app, 'GET', '/api/v1/auth/me', {
      headers: { cookie: supportUser.cookie },
    });
    expect(supportMe.json<AuthSessionResponse>().adminRole).toBe('SUPPORT_ADMIN');
    expect(supportMe.json<AuthSessionResponse>().isSuperAdmin).toBe(false);

    // SUPPORT_ADMIN can view dashboard, shops, users, activity; denied plans, billing, role assignment
    expect(
      (
        await invokeApp(h.app, 'GET', ADMIN_ROUTES.dashboard, {
          headers: { cookie: supportUser.cookie },
        })
      ).status,
    ).toBe(200);
    const usersListRes = await invokeApp(h.app, 'GET', `${ADMIN_ROUTES.users}?role=OPERATOR`, {
      headers: { cookie: supportUser.cookie },
    });
    expect(usersListRes.status).toBe(200);
    const opList = usersListRes.json<AdminUserListResponse>();
    expect(opList.items.map((u) => u.email)).toEqual(['op@shop.test']);
    expect(opList.items[0]?.adminRole).toBeUndefined();

    expect(
      (
        await invokeApp(h.app, 'GET', ADMIN_ROUTES.plans, {
          headers: { cookie: supportUser.cookie },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await invokeApp(h.app, 'GET', ADMIN_ROUTES.subscriptions, {
          headers: { cookie: supportUser.cookie },
        })
      ).status,
    ).toBe(403);
    expect(
      (await patchUserRole(h.app, supportUser, operator.session.user!.id, 'AUDITOR')).status,
    ).toBe(403);

    // AUDITOR can read dashboard & activity, denied users & shops
    expect(
      (
        await invokeApp(h.app, 'GET', ADMIN_ROUTES.activity, {
          headers: { cookie: auditorUser.cookie },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await invokeApp(h.app, 'GET', ADMIN_ROUTES.users, {
          headers: { cookie: auditorUser.cookie },
        })
      ).status,
    ).toBe(403);

    // SUPPORT_ADMIN cannot suspend another admin, but can suspend an OPERATOR & revoke their sessions
    expect(
      (await patchUserStatus(h.app, supportUser, auditorUser.session.user!.id, false)).status,
    ).toBe(403);

    const suspendOp = await patchUserStatus(h.app, supportUser, operator.session.user!.id, false);
    expect(suspendOp.status).toBe(200);
    expect(suspendOp.json<AdminUserRowDto>().isActive).toBe(false);

    const opMeAfterSuspend = await invokeApp(h.app, 'GET', '/api/v1/auth/me', {
      headers: { cookie: operator.cookie },
    });
    expect(opMeAfterSuspend.json<AuthSessionResponse>().authenticated).toBe(false);

    // Suspended filter matches operator
    const suspendedRes = await invokeApp(h.app, 'GET', `${ADMIN_ROUTES.users}?status=SUSPENDED`, {
      headers: { cookie: superAdmin.cookie },
    });
    expect(suspendedRes.json<AdminUserListResponse>().items.map((u) => u.email)).toEqual([
      'op@shop.test',
    ]);
  });

  it('prevents self-modification, env Super Admin override, and records audits on role revocation', async () => {
    const h = createTestHarness({ superAdminEmails: [ENV_SUPER_ADMIN] });
    const superAdmin = await signInTestUser(h.app, h.sentOtps, ENV_SUPER_ADMIN);
    const billingAdmin = await signInTestUser(h.app, h.sentOtps, 'billing@palnadu.dev');
    const standaloneUser = await signInTestUser(h.app, h.sentOtps, 'lone@user.test');

    expect(
      (await patchUserRole(h.app, superAdmin, superAdmin.session.user!.id, 'AUDITOR')).status,
    ).toBe(409);
    expect(
      (await patchUserStatus(h.app, superAdmin, superAdmin.session.user!.id, false)).status,
    ).toBe(409);

    expect(
      (await patchUserRole(h.app, superAdmin, billingAdmin.session.user!.id, 'BILLING_ADMIN'))
        .status,
    ).toBe(200);

    const noShopRes = await invokeApp(h.app, 'GET', `${ADMIN_ROUTES.users}?role=NO_SHOP`, {
      headers: { cookie: superAdmin.cookie },
    });
    expect(noShopRes.json<AdminUserListResponse>().items.map((u) => u.email)).toEqual([
      standaloneUser.session.user!.email,
    ]);

    // BILLING_ADMIN cannot modify env Super Admin
    expect(
      (await patchUserRole(h.app, billingAdmin, superAdmin.session.user!.id, null)).status,
    ).toBe(403);

    // Revoking BILLING_ADMIN drops admin access immediately
    const revoked = await patchUserRole(h.app, superAdmin, billingAdmin.session.user!.id, null);
    expect(revoked.status).toBe(200);
    expect(revoked.json<AdminUserRowDto>().adminRole).toBeUndefined();

    expect(
      (
        await invokeApp(h.app, 'GET', ADMIN_ROUTES.plans, {
          headers: { cookie: billingAdmin.cookie },
        })
      ).status,
    ).toBe(403);

    const activityRes = await invokeApp(h.app, 'GET', ADMIN_ROUTES.activity, {
      headers: { cookie: superAdmin.cookie },
    });
    const actions = activityRes.json<AdminActivityResponse>().items.map((i) => i.action);
    expect(actions).toContain('ADMIN_USER_ROLE_UPDATED');
  });
});
