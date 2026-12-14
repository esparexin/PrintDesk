import { describe, expect, it } from 'vitest';
import {
  canRolePerform,
  DEFAULT_OPERATOR_MENU_KEY,
  DEFAULT_OPERATOR_ORDER_QUEUE_FILTER,
  getRoleCapabilities,
  getVisibleAccountMenus,
  getVisibleOperatorMenus,
  getVisiblePrimaryMenus,
  matchesOperatorOrderQueueFilter,
  OPERATOR_MENU_KEYS,
  OPERATOR_ORDER_QUEUE_FILTERS,
  OperatorOrderListQuerySchema,
  resolveOperatorMenuKey,
  toOperatorOrderListQuery,
} from '../index.js';

describe('Operator navigation, role capabilities, and queue filter contracts', () => {
  it('enforces role capabilities for OWNER, OPERATOR, and unauthenticated/null roles', () => {
    expect(getRoleCapabilities('OWNER')).toEqual({
      canOperateOrders: true,
      canViewShopQr: true,
      canManageShopProfile: true,
      canManageShopSettings: true,
      canDeleteShop: true,
      canManageStaff: true,
      canViewShopActivity: true,
      canManageBilling: true,
    });
    expect(getRoleCapabilities('OPERATOR')).toEqual({
      canOperateOrders: true,
      canViewShopQr: true,
      canManageShopProfile: false,
      canManageShopSettings: false,
      canDeleteShop: false,
      canManageStaff: false,
      canViewShopActivity: false,
      canManageBilling: false,
    });
    expect(getRoleCapabilities(null)).toEqual({
      canOperateOrders: false,
      canViewShopQr: false,
      canManageShopProfile: false,
      canManageShopSettings: false,
      canDeleteShop: false,
      canManageStaff: false,
      canViewShopActivity: false,
      canManageBilling: false,
    });
    expect(canRolePerform('OPERATOR', 'canManageBilling')).toBe(false);
    expect(canRolePerform('OPERATOR', 'canDeleteShop')).toBe(false);
    expect(canRolePerform('OWNER', 'canManageStaff')).toBe(true);
    expect(canRolePerform('OWNER', 'canDeleteShop')).toBe(true);
  });

  it('computes authorized horizontal primary and account-menu items by role, shop presence, and ownership', () => {
    const ownerPrimary = getVisiblePrimaryMenus({
      activeShopRole: 'OWNER',
      hasActiveShop: true,
      hasOwnedShop: true,
    });
    expect(ownerPrimary.map((m) => m.key)).toEqual([
      'print-requests',
      'shop-qr',
      'shop-profile',
      'staff',
      'activity',
      'shop-settings',
      'billing',
    ]);
    expect(ownerPrimary.map((m) => m.label)).toEqual([
      'Print Requests',
      'Shop QR Code',
      'Shop Profile',
      'Staff',
      'Activity History',
      'Settings',
      'Billing & Plan',
    ]);
    expect(
      getVisibleAccountMenus({
        activeShopRole: 'OWNER',
        hasActiveShop: true,
        hasOwnedShop: true,
      }).map((m) => m.key),
    ).toEqual(['account', 'help']);

    const ownerMenus = getVisibleOperatorMenus({
      activeShopRole: 'OWNER',
      hasActiveShop: true,
      hasOwnedShop: true,
    });
    expect(ownerMenus.map((m) => m.key)).toEqual([...OPERATOR_MENU_KEYS]);

    const operatorMenus = getVisibleOperatorMenus({
      activeShopRole: 'OPERATOR',
      hasActiveShop: true,
      hasOwnedShop: false,
    });
    expect(operatorMenus.map((m) => m.key)).toEqual([
      'print-requests',
      'shop-qr',
      'account',
      'help',
    ]);

    // Owner of another shop switched into a shop where they are OPERATOR must not see management/billing for that shop
    const ownerActingAsOperatorMenus = getVisibleOperatorMenus({
      activeShopRole: 'OPERATOR',
      hasActiveShop: true,
      hasOwnedShop: true,
    });
    expect(ownerActingAsOperatorMenus.map((m) => m.key)).toEqual([
      'print-requests',
      'shop-qr',
      'account',
      'help',
    ]);

    const zeroShopMenus = getVisibleOperatorMenus({
      activeShopRole: null,
      hasActiveShop: false,
      hasOwnedShop: false,
    });
    expect(zeroShopMenus.map((m) => m.key)).toEqual(['account', 'help']);
    expect(
      getVisiblePrimaryMenus({ activeShopRole: null, hasActiveShop: false, hasOwnedShop: false }),
    ).toEqual([]);

    const zeroActiveWithOwnedMenus = getVisibleOperatorMenus({
      activeShopRole: null,
      hasActiveShop: false,
      hasOwnedShop: true,
    });
    expect(zeroActiveWithOwnedMenus.map((m) => m.key)).toEqual(['billing', 'account', 'help']);
  });

  it('resolves requested menu keys safely against authorized menus', () => {
    const operatorMenus = getVisibleOperatorMenus({
      activeShopRole: 'OPERATOR',
      hasActiveShop: true,
      hasOwnedShop: false,
    });
    expect(DEFAULT_OPERATOR_MENU_KEY).toBe('print-requests');
    expect(resolveOperatorMenuKey('shop-qr', operatorMenus)).toBe('shop-qr');
    expect(resolveOperatorMenuKey('staff', operatorMenus)).toBe('print-requests');
    expect(resolveOperatorMenuKey('billing', operatorMenus)).toBe('print-requests');
    expect(resolveOperatorMenuKey('unknown-tab', operatorMenus)).toBe('print-requests');

    const zeroShopMenus = getVisibleOperatorMenus({
      activeShopRole: null,
      hasActiveShop: false,
      hasOwnedShop: false,
    });
    expect(resolveOperatorMenuKey('print-requests', zeroShopMenus)).toBe('account');
  });

  it('defaults Print Requests filter to RECEIVED and supports dedicated EXPIRED filter', () => {
    expect(DEFAULT_OPERATOR_ORDER_QUEUE_FILTER).toBe('RECEIVED');
    expect(OPERATOR_ORDER_QUEUE_FILTERS).toEqual([
      'RECEIVED',
      'IN_PROGRESS',
      'READY_FOR_PICKUP',
      'COLLECTED',
      'EXPIRED',
      'ALL',
    ]);

    expect(toOperatorOrderListQuery({ page: 1, limit: 20, queueFilter: 'RECEIVED' })).toEqual({
      page: 1,
      limit: 20,
      status: 'RECEIVED',
      expired: 'exclude',
    });
    expect(
      toOperatorOrderListQuery({ page: 2, limit: 20, q: ' PD-1001 ', queueFilter: 'EXPIRED' }),
    ).toEqual({
      page: 2,
      limit: 20,
      q: 'PD-1001',
      expired: 'only',
    });
    expect(toOperatorOrderListQuery({ page: 1, limit: 20, queueFilter: 'ALL' })).toEqual({
      page: 1,
      limit: 20,
    });

    expect(OperatorOrderListQuerySchema.parse({ expired: 'only' }).expired).toBe('only');
    expect(() => OperatorOrderListQuerySchema.parse({ expired: 'invalid' })).toThrow();

    const nowMs = Date.parse('2026-12-14T12:00:00.000Z');
    const activeOrder = {
      orderNumber: 'PD-1001',
      customerName: 'Kalyan',
      status: 'RECEIVED' as const,
      expiresAt: '2026-12-14T18:00:00.000Z',
    };
    const expiredOrder = {
      orderNumber: 'PD-1002',
      customerName: 'Ananya',
      status: 'RECEIVED' as const,
      expiresAt: '2026-12-14T10:00:00.000Z',
    };

    expect(matchesOperatorOrderQueueFilter(activeOrder, 'RECEIVED', '', nowMs)).toBe(true);
    expect(matchesOperatorOrderQueueFilter(expiredOrder, 'RECEIVED', '', nowMs)).toBe(false);
    expect(matchesOperatorOrderQueueFilter(activeOrder, 'EXPIRED', '', nowMs)).toBe(false);
    expect(matchesOperatorOrderQueueFilter(expiredOrder, 'EXPIRED', '', nowMs)).toBe(true);
    expect(matchesOperatorOrderQueueFilter(expiredOrder, 'EXPIRED', 'ananya', nowMs)).toBe(true);
    expect(matchesOperatorOrderQueueFilter(expiredOrder, 'ALL', '', nowMs)).toBe(true);
  });
});
