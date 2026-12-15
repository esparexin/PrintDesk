import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AgreementAcceptanceControl } from '../components/legal/AgreementAcceptanceControl';
import { AgreementGatePanel } from '../components/legal/AgreementGatePanel';
import { ShopOnboardingForm } from '../components/shop/ShopOnboardingForm';
import { PendingMyInvitesBanner } from '../components/shop/PendingMyInvitesBanner';
import { CustomerUploadForm } from '../components/storefront/CustomerUploadForm';

describe('Phase 02 agreement acceptance UI and customer upload legal notice', () => {
  it('renders unchecked-by-default clickwrap controls, gate panel, and non-blocking customer notice', () => {
    const controlHtml = renderToStaticMarkup(
      createElement(AgreementAcceptanceControl, {
        id: 'test-agree',
        checked: false,
        documents: [
          {
            key: 'SHOP_OWNER_AGREEMENT',
            title: 'Shop Owner Confidentiality & Accountability Agreement',
            summary: 'Prohibits unauthorized downloads and screenshots.',
            version: '2026.12.1',
            contentHash: 'a'.repeat(64),
            routePath: '/legal',
          },
        ],
        label: 'I agree to the confidentiality terms.',
        onChange: () => undefined,
      }),
    );
    expect(controlHtml).not.toContain('checked=""');
    expect(controlHtml).toContain('href="/legal"');
    expect(controlHtml).toContain('Shop Owner Confidentiality &amp; Accountability Agreement');

    const gateHtml = renderToStaticMarkup(
      createElement(AgreementGatePanel, {
        status: {
          shopId: 'shop_1',
          role: 'OPERATOR',
          requiredDocuments: [],
          acceptances: [],
          missingKeys: ['STAFF_CONFIDENTIALITY_AGREEMENT'],
          requiresAcceptance: true,
        },
        busy: false,
        error: null,
        onAccept: async () => true,
      }),
    );
    expect(gateHtml).toContain('Agreement acceptance required');
    expect(gateHtml).toContain('Accept and continue');
    expect(gateHtml).not.toContain('checked=""');

    const onboardingHtml = renderToStaticMarkup(
      createElement(ShopOnboardingForm, {
        title: 'Set up your print shop',
        busy: false,
        onSubmit: async () => true,
      }),
    );
    expect(onboardingHtml).toContain('shop-create-agreements');
    expect(onboardingHtml).toContain('href="/legal"');
    expect(onboardingHtml).not.toContain('checked=""');

    const inviteHtml = renderToStaticMarkup(
      createElement(PendingMyInvitesBanner, {
        invitations: [],
        urlToken: 't'.repeat(24),
        busy: false,
        error: null,
        notice: null,
        onAccept: async () => true,
        onDecline: async () => true,
      }),
    );
    expect(inviteHtml).toContain('staff-invite-agreements');
    expect(inviteHtml).toContain('href="/legal"');
    expect(inviteHtml).not.toContain('checked=""');

    const customerHtml = renderToStaticMarkup(
      createElement(CustomerUploadForm, {
        shop: { name: 'Lakshmi Prints', slug: 'lakshmi-prints', isActive: true },
      }),
    );
    expect(customerHtml).toContain('No account needed; files expire automatically');
    expect(customerHtml).toContain('href="/legal"');
    expect(customerHtml).toContain('href="/privacy"');
    expect(customerHtml).not.toContain('checked=""');
  });
});
