import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ShopDetailDto } from '@printdesk/contracts';
import { LoginOtpForm } from '../components/auth/LoginOtpForm';
import { MemberManager } from '../components/shop/MemberManager';
import { ShopQrCard } from '../components/shop/ShopQrCard';
import { ShopSettingsPanel } from '../components/shop/ShopSettingsPanel';
import { ShopSwitcher } from '../components/shop/ShopSwitcher';
import { AppShell } from '../components/ui/AppShell';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { FormField } from '../components/ui/FormField';
import { Panel } from '../components/ui/Panel';
import { SelectField } from '../components/ui/SelectField';
import { StatusBanner } from '../components/ui/StatusBanner';
import { BRANDING_ASSETS } from '../lib/branding';
import { ROOT_LAYOUT_METADATA } from '../lib/seo/metadata';

const noop = () => undefined;
const asyncOk = async () => 'ok' as const;

const SAMPLE_SHOP: ShopDetailDto = {
  id: 'shop_1',
  name: 'Sunrise Print',
  slug: 'sunrise-print',
  isActive: true,
  archivedAt: null,
  myRole: 'OWNER',
  members: [
    {
      memberId: 'mem_1',
      userId: 'user_1',
      email: 'owner@sunrise.test',
      name: null,
      role: 'OWNER',
      joinedAt: '2026-12-12T00:00:00.000Z',
    },
  ],
  createdAt: '2026-12-12T00:00:00.000Z',
};

describe('phase 04B accessible UI primitives and role-gated views', () => {
  it('enforces 44px brand target, 16px mobile inputs, and aria-invalid error wiring', () => {
    const shellHtml = renderToStaticMarkup(
      createElement(AppShell, { userEmail: 'owner@sunrise.test', onLogout: noop }, 'Body'),
    );
    expect(shellHtml).toContain('min-h-11');
    expect(shellHtml).toContain(BRANDING_ASSETS.headerSvg);
    expect(shellHtml).toContain('width="529"');
    expect(shellHtml).toContain('height="136"');
    expect(shellHtml).toContain('owner@sunrise.test');
    expect(shellHtml).toContain('Sign out');
    expect(shellHtml).toContain('data-brand-footer="workspace"');
    expect(shellHtml).toContain('href="https://palnadu.dev"');
    expect(shellHtml).toContain('referrerPolicy="no-referrer"');

    const customerShellHtml = renderToStaticMarkup(
      createElement(AppShell, { footerVariant: 'customer' }, 'Storefront body'),
    );
    expect(customerShellHtml).toContain('data-brand-footer="customer"');
    expect(customerShellHtml).toContain('Powered by');
    expect(customerShellHtml).toContain('Palnadu.dev');
    expect(customerShellHtml).toContain('rel="noopener noreferrer"');
    expect(customerShellHtml).toContain('referrerPolicy="no-referrer"');
    expect(customerShellHtml.match(/<footer\b/g)).toHaveLength(1);
    const icons = ROOT_LAYOUT_METADATA.icons as {
      icon: Array<{ url: string; sizes?: string }>;
      apple: Array<{ url: string; sizes?: string }>;
    };
    expect(icons.icon.map((item) => item.url)).toEqual([
      BRANDING_ASSETS.markSvg,
      BRANDING_ASSETS.faviconPng,
    ]);
    expect(icons.apple[0]?.url).toBe(BRANDING_ASSETS.appleTouchIconPng);

    const fieldHtml = renderToStaticMarkup(
      createElement(FormField, {
        id: 'email-field',
        label: 'Work email',
        hint: 'Enter your email',
        error: 'Invalid email',
      }),
    );
    expect(fieldHtml).toContain('min-h-11');
    expect(fieldHtml).toContain('text-base');
    expect(fieldHtml).toContain('aria-invalid="true"');
    expect(fieldHtml).toContain('aria-describedby="email-field-hint email-field-error"');
    expect(fieldHtml).toContain('role="alert"');

    const selectHtml = renderToStaticMarkup(
      createElement(SelectField, {
        id: 'role-field',
        label: 'Role',
        options: [{ value: 'OWNER', label: 'OWNER' }],
      }),
    );
    expect(selectHtml).toContain('min-h-11');
    expect(selectHtml).toContain('text-base');
  });

  it('renders OTP field-level validation and accessible one-time-code input attributes', () => {
    const emailStepHtml = renderToStaticMarkup(
      createElement(LoginOtpForm, {
        email: '',
        onEmailChange: noop,
        code: '',
        onCodeChange: noop,
        step: 'email',
        cooldownSeconds: 0,
        submitting: false,
        emailError: 'Valid email required',
        codeError: null,
        error: null,
        info: null,
        onSendCode: asyncOk,
        onVerifyCode: asyncOk,
        onResend: asyncOk,
        onChangeEmail: noop,
      }),
    );
    expect(emailStepHtml).toContain('aria-invalid="true"');
    expect(emailStepHtml).toContain('Valid email required');

    const codeStepHtml = renderToStaticMarkup(
      createElement(LoginOtpForm, {
        email: 'owner@sunrise.test',
        onEmailChange: noop,
        code: '',
        onCodeChange: noop,
        step: 'code',
        cooldownSeconds: 45,
        submitting: false,
        emailError: null,
        codeError: null,
        error: null,
        info: 'Code sent',
        onSendCode: asyncOk,
        onVerifyCode: asyncOk,
        onResend: asyncOk,
        onChangeEmail: noop,
      }),
    );
    expect(codeStepHtml).toContain('autoComplete="one-time-code"');
    expect(codeStepHtml).toContain('inputMode="numeric"');
    expect(codeStepHtml).toContain('Resend in 45s');
  });

  it('renders owner vs operator controls, native confirm dialog, and QR URL safely', () => {
    const ownerSettings = renderToStaticMarkup(
      createElement(ShopSettingsPanel, { shop: SAMPLE_SHOP, busy: false, onSave: vi.fn() }),
    );
    expect(ownerSettings).toContain('Save operational settings');
    expect(ownerSettings).toContain('sunrise-print');
    expect(ownerSettings).toContain('Danger zone');

    const operatorSettings = renderToStaticMarkup(
      createElement(ShopSettingsPanel, {
        shop: { ...SAMPLE_SHOP, myRole: 'OPERATOR' },
        busy: false,
        onSave: vi.fn(),
      }),
    );
    expect(operatorSettings).not.toContain('Save operational settings');
    expect(operatorSettings).not.toContain('Danger zone');
    expect(operatorSettings).toContain('Operator view only');

    const memberHtml = renderToStaticMarkup(
      createElement(MemberManager, {
        members: SAMPLE_SHOP.members,
        invitations: [],
        myRole: 'OWNER',
        busy: false,
        onSendInvite: async () => true,
        onRevokeInvite: async () => true,
        onRemoveMember: vi.fn(),
      }),
    );
    expect(memberHtml).toContain('<caption class="sr-only">Shop team members</caption>');
    expect(memberHtml).toContain('<dialog');
    expect(memberHtml).toContain('Remove team member?');

    const dialogHtml = renderToStaticMarkup(
      createElement(ConfirmDialog, {
        open: false,
        title: 'Confirm removal',
        description: 'Remove user?',
        confirmLabel: 'Confirm',
        onConfirm: noop,
        onClose: noop,
      }),
    );
    expect(dialogHtml).toContain('aria-labelledby');

    const qrHtml = renderToStaticMarkup(createElement(ShopQrCard, { shop: SAMPLE_SHOP }));
    expect(qrHtml).toContain('/s/sunrise-print');
    expect(qrHtml).toContain('Download PNG');
    expect(qrHtml).toContain('Download SVG');

    const switcherHtml = renderToStaticMarkup(
      createElement(ShopSwitcher, {
        memberships: [
          {
            shopId: 'shop_1',
            shopName: 'Sunrise Print',
            shopSlug: 'sunrise-print',
            shopActive: true,
            role: 'OWNER',
          },
        ],
        activeShopId: 'shop_1',
        detail: SAMPLE_SHOP,
        onSelectShop: noop,
      }),
    );
    expect(switcherHtml.match(/Sunrise Print/g)).toHaveLength(1);
    expect(switcherHtml).not.toContain('Register another shop');

    const smButtonHtml = renderToStaticMarkup(createElement(Button, { size: 'sm' }, 'Compact'));
    expect(smButtonHtml).toContain('px-2.5');
    expect(smButtonHtml).not.toContain('px-4');

    const wideShellHtml = renderToStaticMarkup(
      createElement(AppShell, { contentWidth: 'wide' }, 'Wide'),
    );
    expect(wideShellHtml).toContain('max-w-7xl');
    expect(wideShellHtml).not.toContain('max-w-6xl');

    const panelNoneHtml = renderToStaticMarkup(createElement(Panel, { padding: 'none' }, 'Flat'));
    expect(panelNoneHtml).toContain('p-0');
    expect(panelNoneHtml).not.toContain('p-5');

    const warnHtml = renderToStaticMarkup(
      createElement(StatusBanner, { tone: 'warning', message: 'Low' }),
    );
    expect(warnHtml).toContain('--color-warning');

    const errSelectHtml = renderToStaticMarkup(
      createElement(SelectField, {
        id: 'sel-err',
        label: 'Type',
        labelHidden: true,
        error: 'Required',
        options: [{ value: 'a', label: 'A' }],
      }),
    );
    expect(errSelectHtml).toContain('sr-only');
    expect(errSelectHtml).toContain('aria-invalid="true"');
  });
});
