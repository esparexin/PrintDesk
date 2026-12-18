import { describe, expect, it } from 'vitest';
import {
  ADMIN_ROLES,
  AuthSessionResponseSchema,
  buildSystemPlatformAccess,
  canAccessPlatformConsole,
  CreatePlatformRoleSchema,
  getVisiblePlatformConsoleTabs,
  hasPlatformPermission,
  OnboardPlatformStaffSchema,
  PLATFORM_PERMISSION_GROUPS,
  PLATFORM_PERMISSIONS,
  PLATFORM_RBAC_ROUTES,
  SYSTEM_PLATFORM_ROLE_PRESETS,
} from '../index.js';

describe('Platform RBAC contracts & granular permissions SSOT', () => {
  it('defines unique grouped permissions covering every PLATFORM_PERMISSIONS entry', () => {
    const grouped = PLATFORM_PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));
    expect(new Set(grouped).size).toBe(grouped.length);
    expect(new Set(grouped)).toEqual(new Set(PLATFORM_PERMISSIONS));
    expect(PLATFORM_RBAC_ROUTES.platformRoles).toBe('/api/v1/admin/platform-roles');
    expect(PLATFORM_RBAC_ROUTES.platformStaff).toBe('/api/v1/admin/platform-staff');
    expect(PLATFORM_RBAC_ROUTES.owners).toBe('/api/v1/admin/owners');
  });

  it('evaluates fail-closed permission checks and visible console tabs', () => {
    expect(canAccessPlatformConsole(null)).toBe(false);
    expect(canAccessPlatformConsole(undefined)).toBe(false);
    expect(hasPlatformPermission(undefined, 'platform.dashboard.view')).toBe(false);
    expect(getVisiblePlatformConsoleTabs(null)).toEqual([]);

    for (const role of ADMIN_ROLES) {
      const access = buildSystemPlatformAccess(role);
      expect(canAccessPlatformConsole(access)).toBe(true);
      expect(hasPlatformPermission(access, 'platform.dashboard.view')).toBe(true);
    }

    const customVerifier = {
      roleId: 'role_1',
      roleKey: 'OFFLINE_VERIFIER',
      roleName: 'Offline Verifier',
      isSystemRole: false,
      isEnvSuperAdmin: false,
      permissions: [
        'platform.dashboard.view' as const,
        'platform.billing.view' as const,
        'platform.billing.verify_offline' as const,
      ],
    };
    expect(getVisiblePlatformConsoleTabs(customVerifier).map((t) => t.key)).toEqual([
      'overview',
      'payments',
      'profile',
    ]);
    expect(hasPlatformPermission(customVerifier, 'platform.roles.manage')).toBe(false);
    expect(hasPlatformPermission(customVerifier, 'platform.owners.manage_status')).toBe(false);
    expect(SYSTEM_PLATFORM_ROLE_PRESETS.AUDITOR.permissions).toEqual([
      'platform.dashboard.view',
      'platform.activity.view',
    ]);
  });

  it('validates role creation, staff onboarding, and undefined-disciplined session payload', () => {
    const parsedRole = CreatePlatformRoleSchema.parse({
      key: 'offline_verifier',
      name: 'Offline Verifier',
      description: 'Verifies offline UTR payments',
      permissions: ['platform.billing.view', 'platform.billing.verify_offline'],
    });
    expect(parsedRole.key).toBe('OFFLINE_VERIFIER');

    expect(() =>
      CreatePlatformRoleSchema.parse({
        key: 'dup',
        name: 'Dup',
        permissions: ['platform.billing.view', 'platform.billing.view'],
      }),
    ).toThrow();

    expect(
      OnboardPlatformStaffSchema.parse({ email: 'Staff@Palnadu.dev', roleId: 'role_1' }).email,
    ).toBe('staff@palnadu.dev');

    const session = AuthSessionResponseSchema.parse({
      authenticated: true,
      user: { id: 'u1', email: 'owner@shop.test', name: null },
      activeShopId: null,
      memberships: [],
      csrfToken: 'csrf',
      isSuperAdmin: false,
    });
    expect(session.platformAccess).toBeUndefined();
    expect(() => AuthSessionResponseSchema.parse({ ...session, platformAccess: null })).toThrow();
  });
});
