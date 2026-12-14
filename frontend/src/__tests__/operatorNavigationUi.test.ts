import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AuthSessionResponse } from '@printdesk/contracts';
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
});
