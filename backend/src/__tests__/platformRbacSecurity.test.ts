import {
  AUTH_ROUTES,
  PLATFORM_RBAC_ROUTES,
  type AuthSessionResponse,
  type PlatformRoleDto,
  type PlatformRoleListResponse,
  type PlatformStaffDto,
  type PlatformStaffListResponse,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { createTestHarness, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

const FOUNDER = 'founder@palnadu.dev';

describe('Platform RBAC role CRUD, staff onboarding, session invalidation, and privilege guards', () => {
  it('supports custom role CRUD, staff onboarding, session invalidation, and privilege-escalation guards', async () => {
    const h = createTestHarness({ superAdminEmails: [FOUNDER] });
    const founder = await signInTestUser(h.app, h.sentOtps, FOUNDER);
    const hdrs = { cookie: founder.cookie, 'x-csrf-token': founder.csrfToken };

    const mgrRoleRes = await invokeApp(h.app, 'POST', PLATFORM_RBAC_ROUTES.platformRoles, {
      headers: hdrs,
      body: {
        key: 'TEAM_LEAD',
        name: 'Team Lead',
        description: 'Manages shops and limited platform staff',
        permissions: [
          'platform.dashboard.view',
          'platform.shops.view',
          'platform.shops.manage_status',
          'platform.roles.view',
          'platform.roles.manage',
          'platform.staff.view',
          'platform.staff.manage',
          'platform.activity.view',
        ],
      },
    });
    expect(mgrRoleRes.status).toBe(201);
    const teamLeadRole = mgrRoleRes.json<PlatformRoleDto>();

    const onboardRes = await invokeApp(h.app, 'POST', PLATFORM_RBAC_ROUTES.platformStaff, {
      headers: hdrs,
      body: { email: 'lead@palnadu.dev', name: 'Ops Lead', roleId: teamLeadRole.id },
    });
    expect(onboardRes.status).toBe(201);
    expect(onboardRes.json<PlatformStaffDto>().roleKey).toBe('TEAM_LEAD');

    const lead = await signInTestUser(h.app, h.sentOtps, 'lead@palnadu.dev');
    expect(lead.session.platformAccess?.roleKey).toBe('TEAM_LEAD');
    const leadHdrs = { cookie: lead.cookie, 'x-csrf-token': lead.csrfToken };

    // Privilege-escalation guard
    expect(
      (
        await invokeApp(h.app, 'POST', PLATFORM_RBAC_ROUTES.platformRoles, {
          headers: leadHdrs,
          body: {
            key: 'ESCALATED',
            name: 'Escalated',
            permissions: ['platform.dashboard.view', 'platform.billing.verify_offline'],
          },
        })
      ).status,
    ).toBe(403);

    const rolesList = await invokeApp(h.app, 'GET', PLATFORM_RBAC_ROUTES.platformRoles, {
      headers: { cookie: founder.cookie },
    });
    const superRole = rolesList
      .json<PlatformRoleListResponse>()
      .items.find((r) => r.key === 'SUPER_ADMIN')!;
    expect(
      (
        await invokeApp(h.app, 'POST', PLATFORM_RBAC_ROUTES.platformStaff, {
          headers: leadHdrs,
          body: { email: 'other@palnadu.dev', roleId: superRole.id },
        })
      ).status,
    ).toBe(403);

    const delRole = (roleId: string) =>
      invokeApp(h.app, 'DELETE', PLATFORM_RBAC_ROUTES.platformRoleById.replace(':roleId', roleId), {
        headers: hdrs,
      });

    // System role protection
    expect((await delRole(superRole.id)).status).toBe(409);
    expect(
      (
        await invokeApp(
          h.app,
          'PATCH',
          PLATFORM_RBAC_ROUTES.platformRoleById.replace(':roleId', superRole.id),
          { headers: hdrs, body: { permissions: ['platform.dashboard.view'] } },
        )
      ).status,
    ).toBe(409);

    // Updating role permissions invalidates active sessions of assigned staff
    expect(
      (
        await invokeApp(
          h.app,
          'PATCH',
          PLATFORM_RBAC_ROUTES.platformRoleById.replace(':roleId', teamLeadRole.id),
          {
            headers: hdrs,
            body: { permissions: ['platform.dashboard.view', 'platform.activity.view'] },
          },
        )
      ).status,
    ).toBe(200);
    const leadMeAfterEdit = await invokeApp(h.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: lead.cookie },
    });
    expect(leadMeAfterEdit.json<AuthSessionResponse>().authenticated).toBe(false);

    // Cannot delete role while staff is assigned; succeeds after removal
    expect((await delRole(teamLeadRole.id)).status).toBe(409);
    const staffList = await invokeApp(h.app, 'GET', PLATFORM_RBAC_ROUTES.platformStaff, {
      headers: { cookie: founder.cookie },
    });
    const leadStaff = staffList
      .json<PlatformStaffListResponse>()
      .items.find((s) => s.email === 'lead@palnadu.dev')!;
    expect(
      (
        await invokeApp(
          h.app,
          'DELETE',
          PLATFORM_RBAC_ROUTES.platformStaffRemove.replace(':staffId', leadStaff.id),
          { headers: hdrs },
        )
      ).status,
    ).toBe(200);
    expect((await delRole(teamLeadRole.id)).status).toBe(200);
  });
});
