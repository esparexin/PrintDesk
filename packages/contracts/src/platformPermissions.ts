import { z } from 'zod';
import type { AdminRole } from './auth.js';

export const PLATFORM_PERMISSIONS = [
  'platform.dashboard.view',
  'platform.shops.view',
  'platform.shops.manage_status',
  'platform.owners.view',
  'platform.owners.manage_status',
  'platform.plans.view',
  'platform.plans.manage',
  'platform.subscriptions.view',
  'platform.subscriptions.manage',
  'platform.billing.view',
  'platform.billing.verify_offline',
  'platform.legal.manage',
  'platform.activity.view',
  'platform.roles.view',
  'platform.roles.manage',
  'platform.staff.view',
  'platform.staff.manage',
] as const;

export const PlatformPermissionSchema = z.enum(PLATFORM_PERMISSIONS);
export type PlatformPermission = z.infer<typeof PlatformPermissionSchema>;

export interface SystemPlatformRolePreset {
  readonly key: AdminRole;
  readonly name: string;
  readonly description: string;
  readonly permissions: readonly PlatformPermission[];
}

export const SYSTEM_PLATFORM_ROLE_PRESETS: Record<AdminRole, SystemPlatformRolePreset> = {
  SUPER_ADMIN: {
    key: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Full platform governance, RBAC administration, billing, and shop oversight.',
    permissions: PLATFORM_PERMISSIONS,
  },
  SUPPORT_ADMIN: {
    key: 'SUPPORT_ADMIN',
    name: 'Support Admin',
    description: 'Customer support oversight for shops, shop owners, and platform activity.',
    permissions: [
      'platform.dashboard.view',
      'platform.shops.view',
      'platform.shops.manage_status',
      'platform.owners.view',
      'platform.owners.manage_status',
      'platform.activity.view',
    ],
  },
  BILLING_ADMIN: {
    key: 'BILLING_ADMIN',
    name: 'Billing Admin',
    description:
      'Subscription plans, owner billing adjustments, invoices, and offline verification.',
    permissions: [
      'platform.dashboard.view',
      'platform.plans.view',
      'platform.plans.manage',
      'platform.subscriptions.view',
      'platform.subscriptions.manage',
      'platform.billing.view',
      'platform.billing.verify_offline',
      'platform.activity.view',
    ],
  },
  AUDITOR: {
    key: 'AUDITOR',
    name: 'Auditor',
    description: 'Read-only access to dashboard summary metrics and audit activity logs.',
    permissions: ['platform.dashboard.view', 'platform.activity.view'],
  },
};

export const PlatformRoleIdentityFields = {
  roleId: z.string().min(1).nullable(),
  roleKey: z.string().min(1),
  roleName: z.string().min(1),
  isSystemRole: z.boolean(),
  isEnvSuperAdmin: z.boolean(),
};

export const PlatformAccessDtoSchema = z.object({
  ...PlatformRoleIdentityFields,
  permissions: z.array(PlatformPermissionSchema),
});
export type PlatformAccessDto = z.infer<typeof PlatformAccessDtoSchema>;

/** Builds an authoritative PlatformAccessDto from a legacy AdminRole preset. */
export function buildSystemPlatformAccess(
  role: AdminRole,
  options: { roleId?: string | null; isEnvSuperAdmin?: boolean } = {},
): PlatformAccessDto {
  const preset = SYSTEM_PLATFORM_ROLE_PRESETS[role];
  return {
    roleId: options.roleId ?? null,
    roleKey: preset.key,
    roleName: preset.name,
    isSystemRole: true,
    isEnvSuperAdmin: Boolean(options.isEnvSuperAdmin),
    permissions: [...preset.permissions],
  };
}

/** Returns true when the resolved platform access grants the specified granular permission. */
export function hasPlatformPermission(
  access: PlatformAccessDto | null | undefined,
  permission: PlatformPermission,
): boolean {
  if (!access) return false;
  return access.permissions.includes(permission);
}

/** Returns true when the resolved platform access grants at least one listed permission. */
export function hasAnyPlatformPermission(
  access: PlatformAccessDto | null | undefined,
  permissions: readonly PlatformPermission[],
): boolean {
  if (!access) return false;
  return permissions.some((permission) => access.permissions.includes(permission));
}

/** Returns true when the resolved platform access grants entry to the /admin console. */
export function canAccessPlatformConsole(access: PlatformAccessDto | null | undefined): boolean {
  return Boolean(access && access.permissions.length > 0);
}
