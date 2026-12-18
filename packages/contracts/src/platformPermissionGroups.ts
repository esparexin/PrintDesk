import { z } from 'zod';
import {
  hasAnyPlatformPermission,
  type PlatformAccessDto,
  type PlatformPermission,
} from './platformPermissions.js';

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

export interface PlatformPermissionMeta {
  readonly key: PlatformPermission;
  readonly label: string;
  readonly description: string;
}

export interface PlatformPermissionGroup {
  readonly id: string;
  readonly label: string;
  readonly permissions: readonly PlatformPermissionMeta[];
}

export const PLATFORM_PERMISSION_GROUPS: readonly PlatformPermissionGroup[] = [
  {
    id: 'overview',
    label: 'Dashboard & Audit',
    permissions: [
      {
        key: 'platform.dashboard.view',
        label: 'View dashboard overview',
        description: 'Access the Admin Console summary metrics.',
      },
      {
        key: 'platform.activity.view',
        label: 'View platform audit logs',
        description: 'Inspect platform-level administrative activity history.',
      },
    ],
  },
  {
    id: 'tenants',
    label: 'Shops & Shop Owners',
    permissions: [
      {
        key: 'platform.shops.view',
        label: 'View shops',
        description: 'Browse registered print shops and storefront status.',
      },
      {
        key: 'platform.shops.manage_status',
        label: 'Enable or disable shops',
        description: 'Suspend or reactivate shop storefront operations.',
      },
      {
        key: 'platform.owners.view',
        label: 'View shop owners',
        description: 'Browse registered shop owner accounts and shop counts.',
      },
      {
        key: 'platform.owners.manage_status',
        label: 'Suspend or activate shop owners',
        description: 'Suspend or reactivate external shop owner accounts.',
      },
    ],
  },
  {
    id: 'billing',
    label: 'Plans, Subscriptions & Billing',
    permissions: [
      {
        key: 'platform.plans.view',
        label: 'View subscription plans',
        description: 'View draft, published, and archived pricing plans.',
      },
      {
        key: 'platform.plans.manage',
        label: 'Manage subscription plans',
        description: 'Create, edit, publish, and archive platform plans.',
      },
      {
        key: 'platform.subscriptions.view',
        label: 'View owner subscriptions',
        description: 'View shop owner trials and active subscription periods.',
      },
      {
        key: 'platform.subscriptions.manage',
        label: 'Manage owner subscriptions',
        description: 'Extend trials, change plans, and adjust staff seat quotas.',
      },
      {
        key: 'platform.billing.view',
        label: 'View payments & invoices',
        description: 'Inspect Razorpay/offline payments, invoices, and config.',
      },
      {
        key: 'platform.billing.verify_offline',
        label: 'Verify offline payments',
        description: 'Approve or reject manual offline UTR payment submissions.',
      },
    ],
  },
  {
    id: 'governance',
    label: 'Platform RBAC & Site Legal',
    permissions: [
      {
        key: 'platform.staff.view',
        label: 'View platform team',
        description: 'View internal platform staff and their assigned roles.',
      },
      {
        key: 'platform.staff.manage',
        label: 'Manage platform team',
        description: 'Onboard internal platform staff, assign roles, and suspend access.',
      },
      {
        key: 'platform.roles.view',
        label: 'View platform roles',
        description: 'Inspect custom and system platform roles and permissions.',
      },
      {
        key: 'platform.roles.manage',
        label: 'Manage platform roles',
        description: 'Create, edit, and delete custom platform RBAC roles.',
      },
      {
        key: 'platform.legal.manage',
        label: 'Manage site legal pages',
        description: 'Edit Contact, Privacy Policy, and Terms & Conditions.',
      },
    ],
  },
] as const;
