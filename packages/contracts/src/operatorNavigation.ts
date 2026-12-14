import { z } from 'zod';
import type { UserRole } from './auth.js';

export const OPERATOR_CAPABILITIES = [
  'canOperateOrders',
  'canViewShopQr',
  'canManageShopSettings',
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
    canManageShopSettings: true,
    canManageStaff: true,
    canViewShopActivity: true,
    canManageBilling: true,
  },
  OPERATOR: {
    canOperateOrders: true,
    canViewShopQr: true,
    canManageShopSettings: false,
    canManageStaff: false,
    canViewShopActivity: false,
    canManageBilling: false,
  },
};

const NO_CAPABILITIES: RoleCapabilities = {
  canOperateOrders: false,
  canViewShopQr: false,
  canManageShopSettings: false,
  canManageStaff: false,
  canViewShopActivity: false,
  canManageBilling: false,
};

/** Returns the authoritative capability flags for a shop membership role (fail-closed if absent). */
export function getRoleCapabilities(role: UserRole | null | undefined): RoleCapabilities {
  if (!role) return NO_CAPABILITIES;
  return Object.hasOwn(ROLE_CAPABILITIES, role) ? ROLE_CAPABILITIES[role] : NO_CAPABILITIES;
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
  'staff',
  'shop-settings',
  'billing',
  'account',
  'help',
] as const;
export const OperatorMenuKeySchema = z.enum(OPERATOR_MENU_KEYS);
export type OperatorMenuKey = z.infer<typeof OperatorMenuKeySchema>;

export const DEFAULT_OPERATOR_MENU_KEY: OperatorMenuKey = 'print-requests';
export const OPERATOR_MENU_QUERY_PARAM = 'section' as const;

export const OPERATOR_MENU_GROUPS = ['operations', 'management', 'account'] as const;
export type OperatorMenuGroup = (typeof OPERATOR_MENU_GROUPS)[number];

export interface OperatorMenuDefinition {
  readonly key: OperatorMenuKey;
  readonly label: string;
  readonly group: OperatorMenuGroup;
  readonly requiresShopMembership: boolean;
  readonly requiresOwnedShop?: boolean;
  readonly requiredCapability?: OperatorCapability;
}

export const OPERATOR_MENU_DEFINITIONS: readonly OperatorMenuDefinition[] = [
  {
    key: 'print-requests',
    label: 'Print Requests',
    group: 'operations',
    requiresShopMembership: true,
    requiredCapability: 'canOperateOrders',
  },
  {
    key: 'shop-qr',
    label: 'Shop QR Code',
    group: 'operations',
    requiresShopMembership: true,
    requiredCapability: 'canViewShopQr',
  },
  {
    key: 'staff',
    label: 'Staff',
    group: 'management',
    requiresShopMembership: true,
    requiredCapability: 'canManageStaff',
  },
  {
    key: 'shop-settings',
    label: 'Shop Settings',
    group: 'management',
    requiresShopMembership: true,
    requiredCapability: 'canManageShopSettings',
  },
  {
    key: 'billing',
    label: 'Billing & Plan',
    group: 'management',
    requiresShopMembership: false,
    requiresOwnedShop: true,
    requiredCapability: 'canManageBilling',
  },
  {
    key: 'account',
    label: 'Account & Security',
    group: 'account',
    requiresShopMembership: false,
  },
  {
    key: 'help',
    label: 'Help & Support',
    group: 'account',
    requiresShopMembership: false,
  },
] as const;

export interface OperatorNavigationContext {
  activeShopRole: UserRole | null;
  hasActiveShop: boolean;
  hasOwnedShop: boolean;
}

/** Returns authorized sidebar menu items for the operator's active shop role and ownership state. */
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
