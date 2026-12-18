import { z } from 'zod';
import type { AdminCapability } from './adminRbac.js';
import { AdminListQuerySchema, SubscriptionStatusSchema } from './adminSubscriptions.js';
import { createPaginatedResponseSchema } from './api.js';
import { EmailSchema } from './auth.js';
import {
  hasAnyPlatformPermission,
  hasPlatformPermission,
  PlatformPermissionSchema,
  PlatformRoleIdentityFields,
  type PlatformAccessDto,
  type PlatformPermission,
} from './platformPermissions.js';

export const PLATFORM_RBAC_ROUTES = {
  owners: '/api/v1/admin/owners',
  ownerStatus: '/api/v1/admin/owners/:ownerUserId/status',
  platformRoles: '/api/v1/admin/platform-roles',
  platformRoleById: '/api/v1/admin/platform-roles/:roleId',
  platformStaff: '/api/v1/admin/platform-staff',
  platformStaffStatus: '/api/v1/admin/platform-staff/:staffId/status',
  platformStaffRole: '/api/v1/admin/platform-staff/:staffId/role',
  platformStaffRemove: '/api/v1/admin/platform-staff/:staffId',
} as const;

export const PLATFORM_CONSOLE_TAB_KEYS = [
  'overview',
  'shops',
  'owners',
  'platform-team',
  'roles',
  'plans',
  'payments',
  'profile',
  'activity',
] as const;
export const PlatformConsoleTabKeySchema = z.enum(PLATFORM_CONSOLE_TAB_KEYS);
export type PlatformConsoleTabKey = z.infer<typeof PlatformConsoleTabKeySchema>;

export interface PlatformConsoleTabDefinition {
  readonly key: PlatformConsoleTabKey;
  readonly label: string;
  readonly requiredAnyPermissions?: readonly PlatformPermission[];
}

export const PLATFORM_CONSOLE_TAB_DEFINITIONS: readonly PlatformConsoleTabDefinition[] = [
  { key: 'overview', label: 'Overview', requiredAnyPermissions: ['platform.dashboard.view'] },
  { key: 'shops', label: 'Shops', requiredAnyPermissions: ['platform.shops.view'] },
  { key: 'owners', label: 'Shop Owners', requiredAnyPermissions: ['platform.owners.view'] },
  {
    key: 'platform-team',
    label: 'Platform Team',
    requiredAnyPermissions: ['platform.staff.view'],
  },
  { key: 'roles', label: 'Roles & Permissions', requiredAnyPermissions: ['platform.roles.view'] },
  {
    key: 'plans',
    label: 'Plans',
    requiredAnyPermissions: ['platform.plans.view', 'platform.subscriptions.view'],
  },
  { key: 'payments', label: 'Payments', requiredAnyPermissions: ['platform.billing.view'] },
  { key: 'profile', label: 'Profile' },
  { key: 'activity', label: 'Activity', requiredAnyPermissions: ['platform.activity.view'] },
] as const;

/** Returns ordered /admin console tabs authorized by the resolved platform access permissions. */
export function getVisiblePlatformConsoleTabs(
  access: PlatformAccessDto | null | undefined,
): readonly PlatformConsoleTabDefinition[] {
  if (!access || access.permissions.length === 0) return [];
  return PLATFORM_CONSOLE_TAB_DEFINITIONS.filter((tab) =>
    tab.requiredAnyPermissions
      ? hasAnyPlatformPermission(access, tab.requiredAnyPermissions)
      : true,
  );
}

export const PlatformRoleKeySchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, 'Role key must be at least 2 characters')
  .max(40, 'Role key must be 40 characters or fewer')
  .regex(/^[A-Z][A-Z0-9_]*$/, 'Role key must start with a letter and use A-Z, 0-9, or _');

export const PlatformRoleNameSchema = z
  .string()
  .trim()
  .min(2, 'Role name must be at least 2 characters')
  .max(60, 'Role name must be 60 characters or fewer');

export const PlatformRoleDescriptionSchema = z.string().trim().max(240).default('');

export const CreatePlatformRoleSchema = z.object({
  key: PlatformRoleKeySchema,
  name: PlatformRoleNameSchema,
  description: PlatformRoleDescriptionSchema,
  permissions: z
    .array(PlatformPermissionSchema)
    .min(1, 'Select at least one permission')
    .refine(
      (items) => new Set(items).size === items.length,
      'Duplicate permissions are not allowed',
    ),
});
export type CreatePlatformRoleInput = z.infer<typeof CreatePlatformRoleSchema>;

export const UpdatePlatformRoleSchema = z
  .object({
    name: PlatformRoleNameSchema.optional(),
    description: z.string().trim().max(240).optional(),
    permissions: z
      .array(PlatformPermissionSchema)
      .min(1, 'Select at least one permission')
      .refine(
        (items) => new Set(items).size === items.length,
        'Duplicate permissions are not allowed',
      )
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((val) => Object.values(val).some((entry) => entry !== undefined), {
    message: 'At least one role field must be updated',
  });
export type UpdatePlatformRoleInput = z.infer<typeof UpdatePlatformRoleSchema>;

export const PlatformRoleDtoSchema = z.object({
  id: z.string().min(1),
  key: PlatformRoleKeySchema,
  name: PlatformRoleNameSchema,
  description: z.string(),
  permissions: z.array(PlatformPermissionSchema),
  isSystem: z.boolean(),
  isActive: z.boolean(),
  assignedUserCount: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PlatformRoleDto = z.infer<typeof PlatformRoleDtoSchema>;

export const PlatformRoleListResponseSchema = z.object({
  items: z.array(PlatformRoleDtoSchema),
});
export type PlatformRoleListResponse = z.infer<typeof PlatformRoleListResponseSchema>;

export const PLATFORM_STAFF_STATUS_FILTERS = ['ALL', 'ACTIVE', 'SUSPENDED'] as const;
export const PlatformStaffStatusFilterSchema = z.enum(PLATFORM_STAFF_STATUS_FILTERS);
export type PlatformStaffStatusFilter = z.infer<typeof PlatformStaffStatusFilterSchema>;

export const PlatformStaffQuerySchema = AdminListQuerySchema.extend({
  status: PlatformStaffStatusFilterSchema.optional(),
  roleId: z.string().trim().min(1).optional(),
});
export type PlatformStaffQuery = z.infer<typeof PlatformStaffQuerySchema>;

export const PlatformStaffDtoSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  email: EmailSchema,
  name: z.string().min(1).nullable(),
  userActive: z.boolean(),
  accessActive: z.boolean(),
  ...PlatformRoleIdentityFields,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PlatformStaffDto = z.infer<typeof PlatformStaffDtoSchema>;

export const PlatformStaffListResponseSchema =
  createPaginatedResponseSchema(PlatformStaffDtoSchema);
export type PlatformStaffListResponse = z.infer<typeof PlatformStaffListResponseSchema>;

export const OnboardPlatformStaffSchema = z.object({
  email: EmailSchema,
  name: z.string().trim().min(1).max(80).optional(),
  roleId: z.string().trim().min(1, 'Select a platform role'),
});
export type OnboardPlatformStaffInput = z.infer<typeof OnboardPlatformStaffSchema>;

export const UpdatePlatformStaffRoleSchema = z.object({
  roleId: z.string().trim().min(1, 'Select a platform role'),
});
export type UpdatePlatformStaffRoleInput = z.infer<typeof UpdatePlatformStaffRoleSchema>;

export const UpdatePlatformStaffStatusSchema = z.object({
  accessActive: z.boolean(),
});
export type UpdatePlatformStaffStatusInput = z.infer<typeof UpdatePlatformStaffStatusSchema>;

export const AdminOwnersQuerySchema = AdminListQuerySchema.extend({
  status: PlatformStaffStatusFilterSchema.optional(),
});
export type AdminOwnersQuery = z.infer<typeof AdminOwnersQuerySchema>;

export const AdminOwnerShopSummaryDtoSchema = z.object({
  shopId: z.string().min(1),
  shopName: z.string().min(1),
  shopSlug: z.string().min(1),
  staffCount: z.number().int().nonnegative(),
  isActive: z.boolean(),
  archivedAt: z.iso.datetime().nullable(),
});
export type AdminOwnerShopSummaryDto = z.infer<typeof AdminOwnerShopSummaryDtoSchema>;

export const AdminOwnerRowDtoSchema = z.object({
  ownerUserId: z.string().min(1),
  email: EmailSchema,
  name: z.string().min(1).nullable(),
  isActive: z.boolean(),
  shops: z.array(AdminOwnerShopSummaryDtoSchema),
  subscriptionStatus: SubscriptionStatusSchema.nullable(),
  planName: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type AdminOwnerRowDto = z.infer<typeof AdminOwnerRowDtoSchema>;

export const AdminOwnerListResponseSchema = createPaginatedResponseSchema(AdminOwnerRowDtoSchema);
export type AdminOwnerListResponse = z.infer<typeof AdminOwnerListResponseSchema>;

export const AdminUpdateOwnerStatusSchema = z.object({
  isActive: z.boolean(),
});
export type AdminUpdateOwnerStatusInput = z.infer<typeof AdminUpdateOwnerStatusSchema>;

export const LEGACY_ADMIN_CAPABILITY_TO_PERMISSION: Record<AdminCapability, PlatformPermission> = {
  canViewDashboard: 'platform.dashboard.view',
  canManageShops: 'platform.shops.view',
  canManageUsers: 'platform.owners.view',
  canManageAdminRoles: 'platform.roles.manage',
  canManagePlans: 'platform.plans.manage',
  canManageSubscriptions: 'platform.subscriptions.manage',
  canManageBilling: 'platform.billing.verify_offline',
  canManageSiteLegal: 'platform.legal.manage',
  canViewActivity: 'platform.activity.view',
};

/** Evaluates a legacy AdminCapability against resolved DB-backed platformAccess permissions. */
export function hasLegacyAdminCapability(
  access: PlatformAccessDto | null | undefined,
  capability: AdminCapability,
): boolean {
  return hasPlatformPermission(access, LEGACY_ADMIN_CAPABILITY_TO_PERMISSION[capability]);
}
