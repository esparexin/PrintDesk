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
import {
  createPlatformRole,
  deletePlatformRole,
  listAdminOwners,
  listPlatformRoles,
  listPlatformStaff,
  onboardPlatformStaff,
  removePlatformStaff,
  updateAdminOwnerStatus,
  updatePlatformRole,
  updatePlatformStaffRole,
  updatePlatformStaffStatus,
} from '../lib/api/platformRbac';
import { setClientCsrfToken } from '../lib/apiClient';

describe('Platform RBAC Admin UI separation and API client', () => {
  it('routes Shop Owners, Platform Team, and Platform Roles through centralized PLATFORM_RBAC_ROUTES with CSRF', async () => {
    const fetchSpy = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      Response.json({ items: [], pagination: { page: 1, limit: 15, total: 0, totalPages: 0 } }),
    );
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    setClientCsrfToken('csrf_rbac_test');

    try {
      await listAdminOwners({ page: 1, limit: 15, status: 'SUSPENDED', search: 'xerox' });
      expect(String(fetchSpy.mock.calls[0]![0])).toContain(
        `${PLATFORM_RBAC_ROUTES.owners}?page=1&limit=15&search=xerox&status=SUSPENDED`,
      );

      await updateAdminOwnerStatus('owner_1', { isActive: false });
      expect(String(fetchSpy.mock.calls[1]![0])).toContain('/api/v1/admin/owners/owner_1/status');
      expect(
        (fetchSpy.mock.calls[1]![1]?.headers as Record<string, string>)[
          SESSION_POLICY.csrfHeaderName
        ],
      ).toBe('csrf_rbac_test');

      await listPlatformRoles();
      expect(String(fetchSpy.mock.calls[2]![0])).toContain(PLATFORM_RBAC_ROUTES.platformRoles);

      await createPlatformRole({
        key: 'OPS_MANAGER',
        name: 'Ops Manager',
        description: 'Shops oversight',
        permissions: ['platform.dashboard.view', 'platform.shops.view'],
      });
      await updatePlatformRole('role_1', { name: 'Operations Manager' });
      await deletePlatformRole('role_1');
      await listPlatformStaff({ page: 1, limit: 15, roleId: 'role_1', status: 'ACTIVE' });
      await onboardPlatformStaff({ email: 'ops@palnadu.dev', roleId: 'role_1' });
      await updatePlatformStaffStatus('ps_1', { accessActive: false });
      await updatePlatformStaffRole('ps_1', { roleId: 'role_2' });
      await removePlatformStaff('ps_1');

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
    expect(getVisiblePlatformConsoleTabs(billingAdmin).map((t) => t.key)).not.toContain('owners');
    expect(getVisiblePlatformConsoleTabs(billingAdmin).map((t) => t.key)).not.toContain(
      'platform-team',
    );
    expect(getVisiblePlatformConsoleTabs(supportAdmin).map((t) => t.key)).toContain('owners');
    expect(getVisiblePlatformConsoleTabs(supportAdmin).map((t) => t.key)).not.toContain('roles');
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
    const html = renderToStaticMarkup(
      createElement(AdminShopsPanel, {
        shops: [sampleShop],
        pagination: { page: 1, limit: 15, total: 1, totalPages: 1 },
        search: '',
        busy: false,
        canManageStatus: true,
        onSearchChange: () => undefined,
        onPageChange: () => undefined,
        onToggleShop: async () => true,
      }),
    );
    expect(html).toContain('Disable shop');
    expect(html).not.toContain('Suspend owner');
    expect(html).not.toContain('Set role');
  });

  it('renders separate Shop Owners, Platform Team, Roles panels and disables ungranted permissions in Role Dialog', () => {
    const supportAccess = buildSystemPlatformAccess('SUPPORT_ADMIN');
    const ownersHtml = renderToStaticMarkup(
      createElement(AdminOwnersPanel, { platformAccess: supportAccess }),
    );
    const teamHtml = renderToStaticMarkup(
      createElement(AdminPlatformTeamPanel, {
        actorUserId: 'u_admin',
        actorAccess: buildSystemPlatformAccess('SUPER_ADMIN'),
      }),
    );
    const rolesHtml = renderToStaticMarkup(
      createElement(AdminPlatformRolesPanel, {
        actorAccess: buildSystemPlatformAccess('SUPER_ADMIN'),
      }),
    );
    const dialogHtml = renderToStaticMarkup(
      createElement(AdminPlatformRoleDialog, {
        open: true,
        role: null,
        actorAccess: supportAccess,
        busy: false,
        onCreate: async () => true,
        onUpdate: async () => true,
        onClose: () => undefined,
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
      onToggleStatus: () => undefined,
      onChangeRole: () => undefined,
      onRemove: () => undefined,
    });
    expect(actions).toEqual([]);
  });
});
