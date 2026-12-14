import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AuthSessionResponse, PublicShopDto, ShopDetailDto } from '@printdesk/contracts';
import { OperatorSectionContent } from '../components/shop/OperatorSectionContent';
import { ShopStorefrontHeader } from '../components/shop/ShopStorefrontHeader';
import { ShopSubscriptionBanner } from '../components/shop/ShopSubscriptionBanner';
import { ShopWorkspaceView } from '../components/shop/ShopWorkspaceView';
import { AppShell } from '../components/ui/AppShell';
import { ProfileMenu } from '../components/ui/ProfileMenu';
import { WorkspaceTopNav } from '../components/ui/WorkspaceTopNav';
import { DEFAULT_ACTIVITY_FILTERS } from '../lib/shopActivityState';

const noop = () => undefined;

function makeSession(role: 'OWNER' | 'OPERATOR' | null): AuthSessionResponse {
  if (!role) {
    return {
      authenticated: true,
      user: { id: 'u1', email: 'new@printdesk.test', name: 'New User' },
      activeShopId: null,
      memberships: [],
      csrfToken: 'csrf_1',
    };
  }
  return {
    authenticated: true,
    user: { id: 'u1', email: `${role.toLowerCase()}@printdesk.test`, name: role },
    activeShopId: 'shop_1',
    memberships: [
      {
        shopId: 'shop_1',
        shopName: 'Sunrise Print',
        shopSlug: 'sunrise',
        shopActive: true,
        role,
      },
    ],
    csrfToken: 'csrf_1',
  };
}

describe('Phase 02 horizontal top navigation and centralized header menus', () => {
  it('renders accessible WorkspaceTopNav and ProfileMenu with Account, Help, and Sign out', () => {
    const navHtml = renderToStaticMarkup(
      createElement(WorkspaceTopNav<'print-requests' | 'shop-qr' | 'shop-profile'>, {
        ariaLabel: 'Workspace menu',
        activeKey: 'shop-qr',
        onSelect: noop,
        items: [
          { key: 'print-requests', label: 'Print Requests' },
          { key: 'shop-qr', label: 'Shop QR Code' },
          { key: 'shop-profile', label: 'Shop Profile' },
        ],
      }),
    );
    expect(navHtml).toContain('aria-label="Workspace menu"');
    expect(navHtml).toContain('aria-current="page"');
    expect(navHtml).toContain('<dialog');
    expect(navHtml).toContain('Menu');
    expect(navHtml).toContain('Shop QR Code');
    expect(navHtml).toContain('Shop Profile');

    const menuHtml = renderToStaticMarkup(
      createElement(ProfileMenu, {
        userEmail: 'owner@printdesk.test',
        onOpenAccount: noop,
        onOpenHelp: noop,
        onLogout: noop,
      }),
    );
    expect(menuHtml).toContain('Account &amp; Security');
    expect(menuHtml).toContain('Help &amp; Support');
    expect(menuHtml).toContain('Sign out');

    const shellHtml = renderToStaticMarkup(
      createElement(
        AppShell,
        {
          userEmail: 'owner@printdesk.test',
          headerActions: createElement('span', null, 'Shop Switcher'),
          onOpenAccount: noop,
          onOpenHelp: noop,
          onLogout: noop,
        },
        'Workspace',
      ),
    );
    expect(shellHtml).toContain('Shop Switcher');
    expect(shellHtml).toContain('Help &amp; Support');
  });

  it('renders role-authorized horizontal top menus for OWNER, OPERATOR, and 0-shop users', () => {
    const ownerHtml = renderToStaticMarkup(
      createElement(ShopWorkspaceView, {
        session: makeSession('OWNER'),
        authError: null,
      }),
    );
    expect(ownerHtml).toContain('Print Requests');
    expect(ownerHtml).toContain('Shop QR Code');
    expect(ownerHtml).toContain('Shop Profile');
    expect(ownerHtml).toContain('Staff');
    expect(ownerHtml).toContain('Activity History');
    expect(ownerHtml).toContain('Settings');
    expect(ownerHtml).toContain('Billing &amp; Plan');
    expect(ownerHtml).not.toContain('Sign out');

    const operatorHtml = renderToStaticMarkup(
      createElement(ShopWorkspaceView, {
        session: makeSession('OPERATOR'),
        authError: null,
      }),
    );
    expect(operatorHtml).toContain('Print Requests');
    expect(operatorHtml).toContain('Shop QR Code');
    expect(operatorHtml).not.toContain('Shop Profile');
    expect(operatorHtml).not.toContain('Activity History');
    expect(operatorHtml).not.toContain('Billing &amp; Plan');

    const zeroShopHtml = renderToStaticMarkup(
      createElement(ShopWorkspaceView, {
        session: makeSession(null),
        authError: null,
      }),
    );
    expect(zeroShopHtml).toContain('Account &amp; Security');
    expect(zeroShopHtml).toContain('Set up your print shop');
    expect(zeroShopHtml).not.toContain('Print Requests');
  });

  it('separates Activity History from Settings and supports Shop Profile section', () => {
    const ownerDetail: ShopDetailDto = {
      id: 'shop_1',
      name: 'Sunrise Print',
      slug: 'sunrise',
      isActive: true,
      archivedAt: null,
      myRole: 'OWNER',
      members: [],
      subscription: {
        planName: 'Starter',
        status: 'EXPIRED',
        billingCycle: 'MONTHLY',
        maxStaffPerOwner: 2,
        trialEndsAt: '2026-12-10T00:00:00.000Z',
        currentPeriodEnd: null,
        acceptingOrders: false,
      },
      createdAt: '2026-11-10T00:00:00.000Z',
    };
    const ownerBanner = renderToStaticMarkup(
      createElement(ShopSubscriptionBanner, {
        detail: ownerDetail,
        compactWarningOnly: true,
        onGoToBilling: noop,
      }),
    );
    expect(ownerBanner).toContain('Open Billing &amp; Plan');

    const baseSectionProps = {
      session: makeSession('OWNER'),
      activeShopId: 'shop_1',
      canCreateOwnedShop: false,
      workspace: {
        shopDetail: ownerDetail,
        loadingDetail: false,
        invitations: [],
        busy: false,
        error: null,
        notice: null,
        refreshDetail: noop,
        registerShop: async () => true,
        saveShopSettings: async () => undefined,
        saveShopProfile: async () => true,
        uploadShopLogo: async () => true,
        removeShopLogo: async () => true,
        deleteActiveShop: async () => true,
        sendInvitation: async () => true,
        revokeInvitation: async () => true,
        updateMemberRole: async () => true,
        removeMember: async () => undefined,
      },
      activity: {
        items: [],
        nextCursor: null,
        filters: DEFAULT_ACTIVITY_FILTERS,
        loading: false,
        loadingMore: false,
        error: null,
        refresh: noop,
        applyFilters: noop,
        resetFilters: noop,
        loadMore: async () => undefined,
      },
      onSelectMenu: noop,
    };

    const settingsHtml = renderToStaticMarkup(
      createElement(OperatorSectionContent, { ...baseSectionProps, activeMenu: 'shop-settings' }),
    );
    expect(settingsHtml).toContain('Shop settings');
    expect(settingsHtml).toContain('Storefront link active');
    expect(settingsHtml).toContain('Danger zone');
    expect(settingsHtml).toContain('Archive shop');
    expect(settingsHtml).toContain('Delete shop');
    expect(settingsHtml).not.toContain('Shop display name');
    expect(settingsHtml).not.toContain('Activity history');

    const activityHtml = renderToStaticMarkup(
      createElement(OperatorSectionContent, { ...baseSectionProps, activeMenu: 'activity' }),
    );
    expect(activityHtml).toContain('Activity history');
    expect(activityHtml).toContain('Apply filters');
    expect(activityHtml).toContain('All categories');
    expect(activityHtml).toContain('Request ref');
    expect(activityHtml).not.toContain('Shop settings');

    const opAccountHtml = renderToStaticMarkup(
      createElement(OperatorSectionContent, {
        ...baseSectionProps,
        canCreateOwnedShop: true,
        activeMenu: 'account',
      }),
    );
    expect(opAccountHtml).toContain('Register your shop');

    const profileHtml = renderToStaticMarkup(
      createElement(OperatorSectionContent, { ...baseSectionProps, activeMenu: 'shop-profile' }),
    );
    expect(profileHtml).toContain('Shop Logo');
    expect(profileHtml).toContain('Business Identity &amp; Address');
    expect(profileHtml).toContain('Save shop profile');

    const publicShop: PublicShopDto = {
      name: 'Sunrise Print',
      slug: 'sunrise',
      isActive: true,
      acceptingOrders: true,
      logo: { assetId: 'a1', mimeType: 'image/png', updatedAt: '2026-12-10T00:00:00.000Z' },
      contactPhone: '+91 9876543210',
      address: { city: 'Guntur', state: 'AP', pinCode: '522001' },
    };
    const storefrontHtml = renderToStaticMarkup(
      createElement(ShopStorefrontHeader, { shop: publicShop }),
    );
    expect(storefrontHtml).toContain('/api/v1/public/shops/sunrise/logo?v=a1');
    expect(storefrontHtml).toContain('Guntur, AP, 522001');
  });
});
