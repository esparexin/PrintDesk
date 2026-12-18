import {
  ADMIN_ROUTES,
  AUTH_ROUTES,
  PlatformRoleDtoSchema,
  PlatformStaffDtoSchema,
  SHOP_ROUTES,
  type AuthSessionResponse,
} from '@printdesk/contracts';
import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { createRequirePlatformPermissionMiddleware } from '../middleware/auth.js';
import { toPlatformRoleDto, toPlatformStaffDto } from '../repositories/platformRbac.types.js';
import { createTestHarness, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

describe('Platform RBAC schemas, repository seeding, and session platformAccess resolution', () => {
  it('resolves DB-backed custom role permissions on session and enforces them in middleware', async () => {
    const h = createTestHarness({ superAdminEmails: ['founder@palnadu.dev'] });
    const founder = await signInTestUser(h.app, h.sentOtps, 'founder@palnadu.dev');
    expect(founder.session.platformAccess?.roleKey).toBe('SUPER_ADMIN');
    expect(founder.session.platformAccess?.isEnvSuperAdmin).toBe(true);
    expect(founder.session.platformAccess?.permissions).toContain('platform.roles.manage');

    const owner = await signInTestUser(h.app, h.sentOtps, 'owner@shop.test');
    expect(owner.session.platformAccess).toBeUndefined();

    // Create a custom role with dashboard + activity only and assign it to an internal user
    const customRole = await h.platformRbacRepos.createRole({
      key: 'OPS_OBSERVER',
      name: 'Ops Observer',
      description: 'Reads dashboard and activity',
      permissions: ['platform.dashboard.view', 'platform.activity.view'],
      actorUserId: founder.session.user!.id,
    });
    const opsUser = await signInTestUser(h.app, h.sentOtps, 'ops@palnadu.dev');
    await h.platformRbacRepos.upsertStaffAccess({
      userId: opsUser.session.user!.id,
      roleId: customRole.id,
      assignedByUserId: founder.session.user!.id,
    });

    const opsMe = await invokeApp(h.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: opsUser.cookie },
    });
    const meBody = opsMe.json<AuthSessionResponse>();
    expect(meBody.platformAccess?.roleKey).toBe('OPS_OBSERVER');
    expect(meBody.platformAccess?.permissions).toEqual([
      'platform.dashboard.view',
      'platform.activity.view',
    ]);
    expect(meBody.adminRole).toBeUndefined();
    expect(meBody.isSuperAdmin).toBe(false);

    // Middleware enforces granular permissions from platformAccess
    expect(
      (
        await invokeApp(h.app, 'GET', ADMIN_ROUTES.dashboard, {
          headers: { cookie: opsUser.cookie },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await invokeApp(h.app, 'GET', ADMIN_ROUTES.activity, {
          headers: { cookie: opsUser.cookie },
        })
      ).status,
    ).toBe(200);
    expect(
      (await invokeApp(h.app, 'GET', ADMIN_ROUTES.shops, { headers: { cookie: opsUser.cookie } }))
        .status,
    ).toBe(403);

    // Revoking platform staff access removes platformAccess and active sessions fail-closed
    const staffRec = await h.platformRbacRepos.findStaffByUserId(opsUser.session.user!.id);
    expect(PlatformRoleDtoSchema.parse(toPlatformRoleDto(customRole)).key).toBe('OPS_OBSERVER');
    expect(PlatformStaffDtoSchema.parse(toPlatformStaffDto(staffRec!)).roleKey).toBe(
      'OPS_OBSERVER',
    );

    // Direct middleware test for granular permission check
    let nextErr: unknown;
    createRequirePlatformPermissionMiddleware('platform.roles.manage')(
      {} as Request,
      {
        locals: { authState: { context: { platformAccess: meBody.platformAccess } } },
      } as unknown as Response,
      (err?: unknown) => void (nextErr = err),
    );
    expect(nextErr).toBeDefined();

    await h.platformRbacRepos.updateStaffStatus({
      staffId: staffRec!.id,
      accessActive: false,
      now: new Date(),
    });
    const meAfterSuspend = await invokeApp(h.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: opsUser.cookie },
    });
    expect(meAfterSuspend.json<AuthSessionResponse>().authenticated).toBe(false);
  });

  it('preserves legacy user.adminRole resolution when PlatformStaff record is absent and lists shop owners cleanly', async () => {
    const h = createTestHarness({ superAdminEmails: ['founder@palnadu.dev'] });
    const legacySupport = await signInTestUser(h.app, h.sentOtps, 'legacy-support@palnadu.dev');
    h.store.users.get(legacySupport.session.user!.id)!.adminRole = 'SUPPORT_ADMIN';

    const meRes = await invokeApp(h.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: legacySupport.cookie },
    });
    expect(meRes.json<AuthSessionResponse>().platformAccess?.roleKey).toBe('SUPPORT_ADMIN');
    expect(meRes.json<AuthSessionResponse>().platformAccess?.permissions).toContain(
      'platform.shops.manage_status',
    );

    const owner = await signInTestUser(h.app, h.sentOtps, 'shopowner@print.test');
    const shopRes = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { name: 'Print Hub', slug: 'print-hub' },
    });
    expect(shopRes.status).toBe(201);

    const owners = await h.platformRbacRepos.listShopOwners({ page: 1, limit: 10 });
    expect(owners.total).toBe(1);
    expect(owners.items[0]?.email).toBe('shopowner@print.test');
    expect(owners.items[0]?.shops[0]?.shopSlug).toBe('print-hub');
  });
});
