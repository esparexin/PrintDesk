import { z } from 'zod';
import type { UserRole } from './auth.js';

export const OPERATOR_CAPABILITIES = [
  'canOperateOrders',
  'canViewShopQr',
  'canManageShopProfile',
  'canManageShopSettings',
  'canDeleteShop',
  'canManageStaff',
  'canViewShopActivity',
  'canManageBilling',
] as const;
export type OperatorCapability = (typeof OPERATOR_CAPABILITIES)[number];
export type RoleCapabilities = Record<OperatorCapability, boolean>;

export const ROLE_CAPABILITIES: Record<UserRole, RoleCapabilities> = {
  OWNER: {
    canOperateOrders: true,
    canViewShopQr: true,
    canManageShopProfile: true,
    canManageShopSettings: true,
    canDeleteShop: true,
    canManageStaff: true,
    canViewShopActivity: true,
    canManageBilling: true,
  },
  OPERATOR: {
    canOperateOrders: true,
    canViewShopQr: true,
    canManageShopProfile: false,
    canManageShopSettings: false,
    canDeleteShop: false,
    canManageStaff: false,
    canViewShopActivity: false,
    canManageBilling: false,
  },
};

const NO_CAPABILITIES: RoleCapabilities = {
  canOperateOrders: false,
  canViewShopQr: false,
  canManageShopProfile: false,
  canManageShopSettings: false,
  canDeleteShop: false,
  canManageStaff: false,
  canViewShopActivity: false,
  canManageBilling: false,
};

/** Returns the authoritative capability flags for a shop membership role (fail-closed if absent). */
export function getRoleCapabilities(role: UserRole | null | undefined): RoleCapabilities {
  if (!role || !Object.hasOwn(ROLE_CAPABILITIES, role)) return NO_CAPABILITIES;
  return ROLE_CAPABILITIES[role];
}

/** Evaluates whether a membership role grants a specific operator capability. */
export function canRolePerform(
  role: UserRole | null | undefined,
  capability: OperatorCapability,
): boolean {
  return getRoleCapabilities(role)[capability];
}

export const OPERATOR_MENU_KEYS = [
  'print-requests',
  'shop-qr',
  'shop-profile',
  'staff',
  'activity',
  'shop-settings',
  'billing',
  'account',
  'help',
] as const;
export const OperatorMenuKeySchema = z.enum(OPERATOR_MENU_KEYS);
export type OperatorMenuKey = z.infer<typeof OperatorMenuKeySchema>;

export const DEFAULT_OPERATOR_MENU_KEY: OperatorMenuKey = 'print-requests';
export const OPERATOR_MENU_QUERY_PARAM = 'section' as const;

export const OPERATOR_MENU_PLACEMENTS = ['primary', 'account-menu'] as const;
export type OperatorMenuPlacement = (typeof OPERATOR_MENU_PLACEMENTS)[number];

export interface OperatorMenuDefinition {
  readonly key: OperatorMenuKey;
  readonly label: string;
  readonly placement: OperatorMenuPlacement;
  readonly requiresShopMembership: boolean;
  readonly requiresOwnedShop?: boolean;
  readonly requiredCapability?: OperatorCapability;
}

export const OPERATOR_MENU_DEFINITIONS: readonly OperatorMenuDefinition[] = [
  {
    key: 'print-requests',
    label: 'Print Requests',
    placement: 'primary',
    requiresShopMembership: true,
    requiredCapability: 'canOperateOrders',
  },
  {
    key: 'shop-qr',
    label: 'Shop QR Code',
    placement: 'primary',
    requiresShopMembership: true,
    requiredCapability: 'canViewShopQr',
  },
  {
    key: 'shop-profile',
    label: 'Shop Profile',
    placement: 'primary',
    requiresShopMembership: true,
    requiredCapability: 'canManageShopProfile',
  },
  {
    key: 'staff',
    label: 'Staff',
    placement: 'primary',
    requiresShopMembership: true,
    requiredCapability: 'canManageStaff',
  },
  {
    key: 'activity',
    label: 'Activity History',
    placement: 'primary',
    requiresShopMembership: true,
    requiredCapability: 'canViewShopActivity',
  },
  {
    key: 'shop-settings',
    label: 'Settings',
    placement: 'primary',
    requiresShopMembership: true,
    requiredCapability: 'canManageShopSettings',
  },
  {
    key: 'billing',
    label: 'Billing & Plan',
    placement: 'primary',
    requiresShopMembership: false,
    requiresOwnedShop: true,
    requiredCapability: 'canManageBilling',
  },
  {
    key: 'account',
    label: 'Account & Security',
    placement: 'account-menu',
    requiresShopMembership: false,
  },
  {
    key: 'help',
    label: 'Help & Support',
    placement: 'account-menu',
    requiresShopMembership: false,
  },
] as const;

export interface OperatorNavigationContext {
  activeShopRole: UserRole | null;
  hasActiveShop: boolean;
  hasOwnedShop: boolean;
}

/** Returns all authorized navigation targets across top bar and account menu. */
export function getVisibleOperatorMenus(
  ctx: OperatorNavigationContext,
): readonly OperatorMenuDefinition[] {
  return OPERATOR_MENU_DEFINITIONS.filter((item) => {
    if (item.requiresShopMembership) {
      if (!ctx.hasActiveShop || !ctx.activeShopRole) return false;
      return item.requiredCapability
        ? canRolePerform(ctx.activeShopRole, item.requiredCapability)
        : true;
    }
    if (item.requiresOwnedShop) {
      if (ctx.hasActiveShop) {
        return item.requiredCapability
          ? canRolePerform(ctx.activeShopRole, item.requiredCapability)
          : ctx.activeShopRole === 'OWNER';
      }
      return ctx.hasOwnedShop;
    }
    return true;
  });
}

/** Returns ordered horizontal primary navigation items for the operator's active shop role. */
export function getVisiblePrimaryMenus(
  ctx: OperatorNavigationContext,
): readonly OperatorMenuDefinition[] {
  return getVisibleOperatorMenus(ctx).filter((item) => item.placement === 'primary');
}

/** Returns account dropdown navigation items authorized for the current user. */
export function getVisibleAccountMenus(
  ctx: OperatorNavigationContext,
): readonly OperatorMenuDefinition[] {
  return getVisibleOperatorMenus(ctx).filter((item) => item.placement === 'account-menu');
}

/** Resolves a requested navigation key against authorized menus with deterministic fallback. */
export function resolveOperatorMenuKey(
  rawKey: string | null | undefined,
  visibleMenus: readonly OperatorMenuDefinition[],
): OperatorMenuKey {
  const parsed = OperatorMenuKeySchema.safeParse(rawKey);
  if (parsed.success && visibleMenus.some((item) => item.key === parsed.data)) {
    return parsed.data;
  }
  return visibleMenus[0]?.key ?? 'account';
}
