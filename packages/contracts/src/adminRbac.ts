import { z } from 'zod';
import { AdminListQuerySchema } from './adminSubscriptions.js';
import { createPaginatedResponseSchema } from './api.js';
import { AdminRoleSchema, EmailSchema, UserRoleSchema, type AdminRole } from './auth.js';

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  SUPPORT_ADMIN: 'Support Admin',
  BILLING_ADMIN: 'Billing Admin',
  AUDITOR: 'Auditor',
};

export const ADMIN_CAPABILITIES = [
  'canViewDashboard',
  'canManageShops',
  'canManageUsers',
  'canManageAdminRoles',
  'canManagePlans',
  'canManageSubscriptions',
  'canManageBilling',
  'canManageSiteLegal',
  'canViewActivity',
] as const;
export type AdminCapability = (typeof ADMIN_CAPABILITIES)[number];
export type AdminRoleCapabilities = Record<AdminCapability, boolean>;

export const ADMIN_ROLE_CAPABILITIES: Record<AdminRole, AdminRoleCapabilities> = {
  SUPER_ADMIN: {
    canViewDashboard: true,
    canManageShops: true,
    canManageUsers: true,
    canManageAdminRoles: true,
    canManagePlans: true,
    canManageSubscriptions: true,
    canManageBilling: true,
    canManageSiteLegal: true,
    canViewActivity: true,
  },
  SUPPORT_ADMIN: {
    canViewDashboard: true,
    canManageShops: true,
    canManageUsers: true,
    canManageAdminRoles: false,
    canManagePlans: false,
    canManageSubscriptions: false,
    canManageBilling: false,
    canManageSiteLegal: false,
    canViewActivity: true,
  },
  BILLING_ADMIN: {
    canViewDashboard: true,
    canManageShops: false,
    canManageUsers: false,
    canManageAdminRoles: false,
    canManagePlans: true,
    canManageSubscriptions: true,
    canManageBilling: true,
    canManageSiteLegal: false,
    canViewActivity: true,
  },
  AUDITOR: {
    canViewDashboard: true,
    canManageShops: false,
    canManageUsers: false,
    canManageAdminRoles: false,
    canManagePlans: false,
    canManageSubscriptions: false,
    canManageBilling: false,
    canManageSiteLegal: false,
    canViewActivity: true,
  },
};

const NO_ADMIN_CAPABILITIES: AdminRoleCapabilities = {
  canViewDashboard: false,
  canManageShops: false,
  canManageUsers: false,
  canManageAdminRoles: false,
  canManagePlans: false,
  canManageSubscriptions: false,
  canManageBilling: false,
  canManageSiteLegal: false,
  canViewActivity: false,
};

/** Returns the authoritative capability flags for a platform admin role (fail-closed if absent). */
export function getAdminRoleCapabilities(
  role: AdminRole | null | undefined,
): AdminRoleCapabilities {
  if (!role || !Object.hasOwn(ADMIN_ROLE_CAPABILITIES, role)) return NO_ADMIN_CAPABILITIES;
  return ADMIN_ROLE_CAPABILITIES[role];
}

/** Evaluates whether a platform admin role grants a specific capability. */
export function canAdminPerform(
  role: AdminRole | null | undefined,
  capability: AdminCapability,
): boolean {
  return getAdminRoleCapabilities(role)[capability];
}

/** Returns whether the given admin role grants access to the /admin console. */
export function canAccessAdminConsole(role: AdminRole | null | undefined): boolean {
  return Boolean(role && Object.hasOwn(ADMIN_ROLE_CAPABILITIES, role));
}

export const ADMIN_TAB_KEYS = [
  'overview',
  'shops',
  'users',
  'plans',
  'payments',
  'profile',
  'activity',
] as const;
export const AdminTabKeySchema = z.enum(ADMIN_TAB_KEYS);
export type AdminTabKey = z.infer<typeof AdminTabKeySchema>;

export interface AdminTabDefinition {
  readonly key: AdminTabKey;
  readonly label: string;
  readonly requiredCapability?: AdminCapability;
}

export const ADMIN_TAB_DEFINITIONS: readonly AdminTabDefinition[] = [
  { key: 'overview', label: 'Overview', requiredCapability: 'canViewDashboard' },
  { key: 'shops', label: 'Shops', requiredCapability: 'canManageShops' },
  { key: 'users', label: 'Users', requiredCapability: 'canManageUsers' },
  { key: 'plans', label: 'Plans', requiredCapability: 'canManagePlans' },
  { key: 'payments', label: 'Payments', requiredCapability: 'canManageBilling' },
  { key: 'profile', label: 'Profile' },
  { key: 'activity', label: 'Activity', requiredCapability: 'canViewActivity' },
] as const;

/** Returns ordered /admin console tabs authorized for the given admin role. */
export function getVisibleAdminTabs(
  role: AdminRole | null | undefined,
): readonly AdminTabDefinition[] {
  if (!canAccessAdminConsole(role)) return [];
  return ADMIN_TAB_DEFINITIONS.filter((tab) =>
    tab.requiredCapability ? canAdminPerform(role, tab.requiredCapability) : true,
  );
}

export const ADMIN_USER_STATUS_FILTERS = ['ALL', 'ACTIVE', 'SUSPENDED'] as const;
export const AdminUserStatusFilterSchema = z.enum(ADMIN_USER_STATUS_FILTERS);
export type AdminUserStatusFilter = z.infer<typeof AdminUserStatusFilterSchema>;

export const ADMIN_USER_ROLE_FILTERS = [
  'ALL',
  'ADMIN_ONLY',
  'OWNER',
  'OPERATOR',
  'NO_SHOP',
] as const;
export const AdminUserRoleFilterSchema = z.enum(ADMIN_USER_ROLE_FILTERS);
export type AdminUserRoleFilter = z.infer<typeof AdminUserRoleFilterSchema>;

export const AdminUsersQuerySchema = AdminListQuerySchema.extend({
  status: AdminUserStatusFilterSchema.optional(),
  role: AdminUserRoleFilterSchema.optional(),
});
export type AdminUsersQuery = z.infer<typeof AdminUsersQuerySchema>;

export const AdminUserMembershipDtoSchema = z.object({
  shopId: z.string().min(1),
  shopName: z.string().min(1),
  shopSlug: z.string().min(1),
  role: UserRoleSchema,
  isActive: z.boolean(),
});
export type AdminUserMembershipDto = z.infer<typeof AdminUserMembershipDtoSchema>;

export const AdminUserRowDtoSchema = z.object({
  id: z.string().min(1),
  email: EmailSchema,
  name: z.string().min(1).nullable(),
  isActive: z.boolean(),
  adminRole: AdminRoleSchema.optional(),
  isEnvSuperAdmin: z.boolean(),
  memberships: z.array(AdminUserMembershipDtoSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type AdminUserRowDto = z.infer<typeof AdminUserRowDtoSchema>;

export const AdminUserListResponseSchema = createPaginatedResponseSchema(AdminUserRowDtoSchema);
export type AdminUserListResponse = z.infer<typeof AdminUserListResponseSchema>;

export const AdminUpdateUserStatusSchema = z.object({
  isActive: z.boolean(),
});
export type AdminUpdateUserStatusInput = z.infer<typeof AdminUpdateUserStatusSchema>;

export const AdminUpdateUserRoleSchema = z.object({
  adminRole: AdminRoleSchema.nullable(),
});
export type AdminUpdateUserRoleInput = z.infer<typeof AdminUpdateUserRoleSchema>;
