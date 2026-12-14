import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AuthSessionResponse, ShopDetailDto } from '@printdesk/contracts';
import { OperatorSectionContent } from '../components/shop/OperatorSectionContent';
import { HelpSupportView } from '../components/shop/HelpSupportSection';
import { ShopSubscriptionBanner } from '../components/shop/ShopSubscriptionBanner';
import { ShopWorkspaceView } from '../components/shop/ShopWorkspaceView';
import { WorkspaceSidebar } from '../components/ui/WorkspaceSidebar';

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

describe('Phase 03 vertical sidebar and centralized operator navigation', () => {
  it('renders accessible WorkspaceSidebar with mobile menu trigger, dialog, and active page indicator', () => {
    const html = renderToStaticMarkup(
      createElement(WorkspaceSidebar<'print-requests' | 'shop-qr' | 'account'>, {
        ariaLabel: 'Workspace menu',
        activeKey: 'shop-qr',
        onSelect: noop,
        items: [
          { key: 'print-requests', label: 'Print Requests', groupLabel: 'Counter' },
          { key: 'shop-qr', label: 'Shop QR Code', groupLabel: 'Counter' },
          { key: 'account', label: 'Account & Security', groupLabel: 'Account' },
        ],
      }),
    );
    expect(html).toContain('aria-label="Workspace menu"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('<dialog');
    expect(html).toContain('Menu');
    expect(html).toContain('Shop QR Code');
    expect(html).toContain('Account &amp; Security');
  });

  it('renders role-authorized sidebar menus for OWNER, OPERATOR, and 0-shop users', () => {
    const ownerHtml = renderToStaticMarkup(
      createElement(ShopWorkspaceView, {
        session: makeSession('OWNER'),
        authError: null,
        onSwitchShop: async () => undefined,
        onLogout: noop,
      }),
    );
    expect(ownerHtml).toContain('Print Requests');
    expect(ownerHtml).toContain('Shop QR Code');
    expect(ownerHtml).toContain('Staff');
    expect(ownerHtml).toContain('Shop Settings');
    expect(ownerHtml).toContain('Billing &amp; Plan');
    expect(ownerHtml).toContain('Account &amp; Security');
    expect(ownerHtml).toContain('Help &amp; Support');
    expect(ownerHtml).toContain('Sign out');

    const operatorHtml = renderToStaticMarkup(
      createElement(ShopWorkspaceView, {
        session: makeSession('OPERATOR'),
        authError: null,
        onSwitchShop: async () => undefined,
        onLogout: noop,
      }),
    );
    expect(operatorHtml).toContain('Print Requests');
    expect(operatorHtml).toContain('Shop QR Code');
    expect(operatorHtml).toContain('Account &amp; Security');
    expect(operatorHtml).toContain('Help &amp; Support');
    expect(operatorHtml).not.toContain('Billing &amp; Plan');
    expect(operatorHtml).not.toContain('Shop Settings');

    const zeroShopHtml = renderToStaticMarkup(
      createElement(ShopWorkspaceView, {
        session: makeSession(null),
        authError: null,
        onSwitchShop: async () => undefined,
      }),
    );
    expect(zeroShopHtml).toContain('Account &amp; Security');
    expect(zeroShopHtml).toContain('Help &amp; Support');
    expect(zeroShopHtml).not.toContain('Print Requests');
  });

  it('renders separated QR, Staff, Shop Settings, Billing, and role-specific expiry warnings cleanly', () => {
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

    const operatorBanner = renderToStaticMarkup(
      createElement(ShopSubscriptionBanner, {
        detail: { ...ownerDetail, myRole: 'OPERATOR' },
        compactWarningOnly: true,
        onGoToBilling: noop,
      }),
    );
    expect(operatorBanner).toContain('shop owner renews the plan');
    expect(operatorBanner).not.toContain('Open Billing &amp; Plan');

    const baseSectionProps = {
      session: makeSession('OWNER'),
      activeShopId: 'shop_1',
      detail: ownerDetail,
      loadingDetail: false,
      invitations: [],
      busy: false,
      canCreateOwnedShop: false,
      activity: {
        items: [],
        nextCursor: null,
        loading: false,
        loadingMore: false,
        error: null,
        refresh: noop,
        loadMore: async () => undefined,
      },
      onSelectMenu: noop,
      onCreateShop: async () => true,
      onSaveSettings: async () => undefined,
      onSendInvite: async () => true,
      onRevokeInvite: async () => true,
      onUpdateRole: async () => true,
      onRemoveMember: async () => undefined,
      onRefreshDetail: noop,
    };

    const qrSectionHtml = renderToStaticMarkup(
      createElement(OperatorSectionContent, { ...baseSectionProps, activeMenu: 'shop-qr' }),
    );
    expect(qrSectionHtml).toContain('Customer QR link');
    expect(qrSectionHtml).not.toContain('Shop settings');
    expect(qrSectionHtml).not.toContain('Team access');

    const staffSectionHtml = renderToStaticMarkup(
      createElement(OperatorSectionContent, { ...baseSectionProps, activeMenu: 'staff' }),
    );
    expect(staffSectionHtml).toContain('Team access');
    expect(staffSectionHtml).toContain('V1 roles:');
    expect(staffSectionHtml).not.toContain('Customer QR link');

    const settingsSectionHtml = renderToStaticMarkup(
      createElement(OperatorSectionContent, {
        ...baseSectionProps,
        activeMenu: 'shop-settings',
      }),
    );
    expect(settingsSectionHtml).toContain('Shop settings');
    expect(settingsSectionHtml).toContain('Activity history');
    expect(settingsSectionHtml).not.toContain('Subscription Renewal');
  });

  it('renders centralized HelpSupportView for loading, unpublished, error, and published contacts', () => {
    const loadingHtml = renderToStaticMarkup(
      createElement(HelpSupportView, { settings: null, loading: true, error: null }),
    );
    expect(loadingHtml).toContain('Loading support details...');

    const unpublishedHtml = renderToStaticMarkup(
      createElement(HelpSupportView, { settings: null, loading: false, error: null }),
    );
    expect(unpublishedHtml).toContain('Support contact details not published yet');
    expect(unpublishedHtml).not.toContain('support@printdesk');

    const errorHtml = renderToStaticMarkup(
      createElement(HelpSupportView, {
        settings: null,
        loading: false,
        error: 'Network unavailable',
      }),
    );
    expect(errorHtml).toContain('Network unavailable');

    const publishedHtml = renderToStaticMarkup(
      createElement(HelpSupportView, {
        loading: false,
        error: null,
        settings: {
          published: true,
          supportEmail: 'help@printdesk.example',
          supportPhone: '+91 90000 00001',
          supportHours: 'Mon-Sat, 9 AM - 6 PM IST',
          businessAddress: null,
          entityName: 'Palnadu.dev',
          jurisdiction: 'Andhra Pradesh, India',
          gstNote: null,
          refundPolicy: null,
          privacyPolicyBody: 'Privacy text',
          termsBody: 'Terms text',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
      }),
    );
    expect(publishedHtml).toContain('help@printdesk.example');
    expect(publishedHtml).toContain('mailto:help@printdesk.example');
    expect(publishedHtml).toContain('Mon-Sat, 9 AM - 6 PM IST');
    expect(publishedHtml).toContain('/contact');
    expect(publishedHtml).toContain('/faq');
    expect(publishedHtml).toContain('/privacy');
    expect(publishedHtml).toContain('/terms');
  });
});
