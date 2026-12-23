import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  PLATFORM_RBAC_ROUTES,
  SESSION_POLICY,
  buildSystemPlatformAccess,
  getVisiblePlatformConsoleTabs,
  type AdminShopRowDto,
} from '@printdesk/contracts';
import { AdminOwnersPanel } from '../components/admin/AdminOwnersPanel';
import { AdminPlatformRoleDialog } from '../components/admin/AdminPlatformRoleDialog';
import { AdminPlatformRolesPanel } from '../components/admin/AdminPlatformRolesPanel';
import { AdminPlatformTeamPanel } from '../components/admin/AdminPlatformTeamPanel';
import { AdminShopsPanel } from '../components/admin/AdminShopsPanel';
import {
  buildPlatformStaffActionItems,
  resolveSessionPlatformAccess,
} from '../lib/adminUserFormatting';
import * as rbacApi from '../lib/api/platformRbac';
import { setClientCsrfToken } from '../lib/apiClient';

describe('Platform RBAC Admin UI separation and API client', () => {
  it('routes Shop Owners, Platform Team, and Platform Roles through centralized PLATFORM_RBAC_ROUTES with CSRF', async () => {
    const ts = { createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z' };
    const roleDto = {
      ...ts,
      id: 'role_1',
      key: 'OPS_MANAGER',
      name: 'Ops Manager',
      description: 'Shops oversight',
      permissions: ['platform.dashboard.view', 'platform.shops.view'],
      isSystem: false,
      isActive: true,
      assignedUserCount: 0,
    };
    const staffDto = {
      ...ts,
      id: 'ps_1',
      userId: 'usr_2',
      email: 'ops@palnadu.dev',
      name: null,
      userActive: true,
      accessActive: true,
      roleId: 'role_1',
      roleKey: 'OPS_MANAGER',
      roleName: 'Ops Manager',
      isSystemRole: false,
      isEnvSuperAdmin: false,
    };
    const ownerDto = {
      ...ts,
      ownerUserId: 'owner_1',
      email: 'owner@xerox.test',
      name: null,
      isActive: false,
      shops: [],
      subscriptionStatus: null,
      planName: null,
    };
    const emptyList = { items: [], pagination: { page: 1, limit: 15, total: 0, totalPages: 0 } };
    const fetchSpy = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.includes('/owners/') && s.endsWith('/status')) return Response.json(ownerDto);
      if (s.includes('/platform-roles/') && init?.method === 'DELETE')
        return Response.json({ deleted: true, roleId: 'role_1' });
      if (s.includes('/platform-roles') && init?.method !== 'GET') return Response.json(roleDto);
      if (s.includes('/platform-staff/') && init?.method === 'DELETE')
        return Response.json({ removed: true, staffId: 'ps_1' });
      if (s.includes('/platform-staff') && init?.method !== 'GET') return Response.json(staffDto);
      return Response.json(emptyList);
    });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    setClientCsrfToken('csrf_rbac_test');

    try {
      await rbacApi.listAdminOwners({ page: 1, limit: 15, status: 'SUSPENDED', search: 'xerox' });
      expect(String(fetchSpy.mock.calls[0]![0])).toContain(
        `${PLATFORM_RBAC_ROUTES.owners}?page=1&limit=15&search=xerox&status=SUSPENDED`,
      );

      await rbacApi.updateAdminOwnerStatus('owner_1', { isActive: false });
      expect(String(fetchSpy.mock.calls[1]![0])).toContain('/api/v1/admin/owners/owner_1/status');
      expect(
        (fetchSpy.mock.calls[1]![1]?.headers as Record<string, string>)[
          SESSION_POLICY.csrfHeaderName
        ],
      ).toBe('csrf_rbac_test');

      await rbacApi.listPlatformRoles();
      expect(String(fetchSpy.mock.calls[2]![0])).toContain(PLATFORM_RBAC_ROUTES.platformRoles);

      await rbacApi.createPlatformRole({
        key: 'OPS_MANAGER',
        name: 'Ops Manager',
        description: 'Shops oversight',
        permissions: ['platform.dashboard.view', 'platform.shops.view'],
      });
      await rbacApi.updatePlatformRole('role_1', { name: 'Operations Manager' });
      await rbacApi.deletePlatformRole('role_1');
      await rbacApi.listPlatformStaff({ page: 1, limit: 15, roleId: 'role_1', status: 'ACTIVE' });
      await rbacApi.onboardPlatformStaff({ email: 'ops@palnadu.dev', roleId: 'role_1' });
      await rbacApi.updatePlatformStaffStatus('ps_1', { accessActive: false });
      await rbacApi.updatePlatformStaffRole('ps_1', { roleId: 'role_2' });
      await rbacApi.removePlatformStaff('ps_1');

      expect(String(fetchSpy.mock.calls[6]![0])).toContain(
        `${PLATFORM_RBAC_ROUTES.platformStaff}?page=1&limit=15&status=ACTIVE&roleId=role_1`,
      );
      expect(fetchSpy.mock.calls[10]![1]?.method).toBe('DELETE');
    } finally {
      globalThis.fetch = originalFetch;
      setClientCsrfToken(null);
    }
  });

  it('strictly separates visible tabs per platform permission profile', () => {
    const superAdmin = resolveSessionPlatformAccess({
      authenticated: true,
      user: { id: 'u_super', email: 'super@palnadu.dev', name: 'Super' },
      activeShopId: null,
      memberships: [],
      csrfToken: 'csrf_test',
      platformAccess: buildSystemPlatformAccess('SUPER_ADMIN'),
    });
    const billingAdmin = buildSystemPlatformAccess('BILLING_ADMIN');
    const supportAdmin = buildSystemPlatformAccess('SUPPORT_ADMIN');

    expect(getVisiblePlatformConsoleTabs(superAdmin).map((t) => t.key)).toEqual([
      'overview',
      'shops',
      'owners',
      'platform-team',
      'roles',
      'plans',
      'payments',
      'profile',
      'activity',
    ]);
    const billingTabs = getVisiblePlatformConsoleTabs(billingAdmin).map((t) => t.key);
    expect(billingTabs).not.toContain('owners');
    expect(billingTabs).not.toContain('platform-team');
    const supportTabs = getVisiblePlatformConsoleTabs(supportAdmin).map((t) => t.key);
    expect(supportTabs).toContain('owners');
    expect(supportTabs).not.toContain('roles');
  });

  it('keeps AdminShopsPanel scoped to shop status without owner suspension or RBAC role controls', () => {
    const sampleShop: AdminShopRowDto = {
      shopId: 's_1',
      shopName: 'Palnadu Print',
      shopSlug: 'palnadu-print',
      isActive: true,
      archivedAt: null,
      ownerUserId: 'u_owner',
      ownerEmail: 'owner@shop.test',
      ownerName: 'Owner',
      ownerActive: true,
      subscriptionStatus: 'ACTIVE',
      maxStaffPerOwner: 3,
      staffCount: 1,
      trialEndsAt: null,
      currentPeriodEnd: null,
      createdAt: '2026-12-12T00:00:00.000Z',
    };
    const noop = () => undefined;
    const noopAsync = async () => true;
    const html = renderToStaticMarkup(
      createElement(AdminShopsPanel, {
        shops: [sampleShop],
        pagination: { page: 1, limit: 15, total: 1, totalPages: 1 },
        search: '',
        busy: false,
        canManageStatus: true,
        onSearchChange: noop,
        onPageChange: noop,
        onToggleShop: noopAsync,
      }),
    );
    expect(html).toContain('Disable shop');
    expect(html).not.toContain('Suspend owner');
    expect(html).not.toContain('Set role');
  });

  it('renders separate Shop Owners, Platform Team, Roles panels and disables ungranted permissions in Role Dialog', () => {
    const noop = () => undefined;
    const noopAsync = async () => true;
    const supportAccess = buildSystemPlatformAccess('SUPPORT_ADMIN');
    const superAccess = buildSystemPlatformAccess('SUPER_ADMIN');
    const ownersHtml = renderToStaticMarkup(
      createElement(AdminOwnersPanel, { platformAccess: supportAccess }),
    );
    const teamHtml = renderToStaticMarkup(
      createElement(AdminPlatformTeamPanel, { actorUserId: 'u_admin', actorAccess: superAccess }),
    );
    const rolesHtml = renderToStaticMarkup(
      createElement(AdminPlatformRolesPanel, { actorAccess: superAccess }),
    );
    const dialogHtml = renderToStaticMarkup(
      createElement(AdminPlatformRoleDialog, {
        open: true,
        role: null,
        actorAccess: supportAccess,
        busy: false,
        onCreate: noopAsync,
        onUpdate: noopAsync,
        onClose: noop,
      }),
    );

    expect(ownersHtml).toContain('Loading shop owners');
    expect(teamHtml).toContain('Loading platform team');
    expect(rolesHtml).toContain('Loading platform roles');
    expect(dialogHtml).toContain('Create custom platform role');
    expect(dialogHtml).toContain('disabled=""');

    const actions = buildPlatformStaffActionItems({
      row: {
        id: 'ps_super',
        userId: 'u_other',
        email: 'root@palnadu.dev',
        name: 'Root',
        userActive: true,
        accessActive: true,
        roleId: 'r_super',
        roleKey: 'SUPER_ADMIN',
        roleName: 'Super Admin',
        isSystemRole: true,
        isEnvSuperAdmin: false,
        createdAt: '2026-12-12T00:00:00.000Z',
        updatedAt: '2026-12-12T00:00:00.000Z',
      },
      actorUserId: 'u_admin',
      actorAccess: supportAccess,
      busy: false,
      onToggleStatus: noop,
      onChangeRole: noop,
      onRemove: noop,
    });
    expect(actions).toEqual([]);
  });
});
