import { describe, expect, it } from 'vitest';
import {
  ADMIN_ROLES,
  ADMIN_ROUTES,
  AdminUpdateUserRoleSchema,
  AdminUpdateUserStatusSchema,
  AdminUserRowDtoSchema,
  canAccessAdminConsole,
  canAdminPerform,
  getAdminRoleCapabilities,
  getVisibleAdminTabs,
} from '../index.js';

describe('Admin RBAC & user directory contracts', () => {
  it('enforces capability matrix fail-closed and maps visible admin tabs', () => {
    expect(ADMIN_ROUTES.users).toBe('/api/v1/admin/users');
    expect(canAccessAdminConsole(null)).toBe(false);
    expect(canAccessAdminConsole(undefined)).toBe(false);
    expect(canAdminPerform(null, 'canViewDashboard')).toBe(false);
    expect(getVisibleAdminTabs(undefined)).toEqual([]);

    for (const role of ADMIN_ROLES) {
      expect(canAccessAdminConsole(role)).toBe(true);
      expect(getAdminRoleCapabilities(role).canViewDashboard).toBe(true);
    }

    expect(canAdminPerform('SUPER_ADMIN', 'canManageAdminRoles')).toBe(true);
    expect(canAdminPerform('SUPPORT_ADMIN', 'canManageUsers')).toBe(true);
    expect(canAdminPerform('SUPPORT_ADMIN', 'canManageAdminRoles')).toBe(false);
    expect(canAdminPerform('SUPPORT_ADMIN', 'canManageBilling')).toBe(false);
    expect(canAdminPerform('BILLING_ADMIN', 'canManageBilling')).toBe(true);
    expect(canAdminPerform('BILLING_ADMIN', 'canManageUsers')).toBe(false);
    expect(canAdminPerform('AUDITOR', 'canViewActivity')).toBe(true);
    expect(canAdminPerform('AUDITOR', 'canManageShops')).toBe(false);

    expect(getVisibleAdminTabs('AUDITOR').map((t) => t.key)).toEqual([
      'overview',
      'profile',
      'activity',
    ]);
    expect(getVisibleAdminTabs('SUPPORT_ADMIN').map((t) => t.key)).toEqual([
      'overview',
      'shops',
      'users',
      'profile',
      'activity',
    ]);
    expect(getVisibleAdminTabs('SUPER_ADMIN').map((t) => t.key)).toEqual([
      'overview',
      'shops',
      'users',
      'plans',
      'payments',
      'profile',
      'activity',
    ]);
  });

  it('validates user row DTO with undefined (not null) for optional adminRole', () => {
    const base = {
      id: 'user_1',
      email: 'operator@printdesk.test',
      name: null,
      isActive: true,
      isEnvSuperAdmin: false,
      memberships: [
        {
          shopId: 'shop_1',
          shopName: 'Main Shop',
          shopSlug: 'main-shop',
          role: 'OPERATOR' as const,
          isActive: true,
        },
      ],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const parsedWithoutRole = AdminUserRowDtoSchema.parse(base);
    expect(parsedWithoutRole.adminRole).toBeUndefined();
    expect(() => AdminUserRowDtoSchema.parse({ ...base, adminRole: null })).toThrow();

    expect(AdminUpdateUserStatusSchema.parse({ isActive: false }).isActive).toBe(false);
    expect(AdminUpdateUserRoleSchema.parse({ adminRole: 'SUPPORT_ADMIN' }).adminRole).toBe(
      'SUPPORT_ADMIN',
    );
    expect(AdminUpdateUserRoleSchema.parse({ adminRole: null }).adminRole).toBeNull();
  });
});
