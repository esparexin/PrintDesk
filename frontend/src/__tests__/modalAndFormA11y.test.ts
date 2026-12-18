import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BillingPaymentDto, SubscriptionPlanDto } from '@printdesk/contracts';
import { AdminRejectPaymentDialog } from '../components/admin/AdminRejectPaymentDialog';
import { AdminPlatformStaffDialog } from '../components/admin/AdminPlatformStaffDialog';
import { BillingOfflinePaymentForm } from '../components/billing/BillingOfflinePaymentForm';
import { ShopDangerZone } from '../components/shop/ShopDangerZone';
import { ShopOnboardingForm } from '../components/shop/ShopOnboardingForm';
import { ShopProfileSection } from '../components/shop/ShopProfileSection';

const noopAsync = async () => false;

const SAMPLE_SHOP = {
  id: 'shop_1',
  name: 'Sunrise',
  slug: 'sunrise',
  isActive: true,
  archivedAt: null,
  myRole: 'OWNER' as const,
  members: [],
  createdAt: '2026-12-12T00:00:00.000Z',
};

const PLAN: SubscriptionPlanDto = {
  id: 'plan_1',
  code: 'starter',
  name: 'Starter',
  description: 'Standard',
  status: 'PUBLISHED',
  currency: 'INR',
  monthlyPriceMinor: 19900,
  yearlyPriceMinor: 199900,
  maxShopsPerOwner: 1,
  maxStaffPerOwner: 2,
  publishedAt: '2026-12-12T00:00:00.000Z',
  archivedAt: null,
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z',
};

const PAYMENT: BillingPaymentDto = {
  id: 'pay_1',
  ownerUserId: 'u_1',
  ownerEmail: 'owner@shop.test',
  planId: 'plan_1',
  planCode: 'starter',
  planName: 'Starter',
  billingCycle: 'MONTHLY',
  method: 'OFFLINE',
  amountMinor: 19900,
  currency: 'INR',
  status: 'PENDING_VERIFICATION',
  maxShopsPerOwner: 1,
  maxStaffPerOwner: 2,
  razorpayOrderId: null,
  razorpayPaymentId: null,
  offlineMode: 'UPI',
  referenceNumber: 'UTR123456',
  notes: null,
  rejectedReason: null,
  invoiceId: null,
  invoiceNumber: null,
  receiptNumber: null,
  submittedAt: '2026-12-12T00:00:00.000Z',
  verifiedAt: null,
  createdAt: '2026-12-12T00:00:00.000Z',
};

describe('form fieldErrors, noValidate, and modal error rendering', () => {
  it('renders noValidate and serverFieldErrors across BillingOfflinePaymentForm, ShopProfileSection, and ShopOnboardingForm', () => {
    const billingHtml = renderToStaticMarkup(
      createElement(BillingOfflinePaymentForm, {
        planId: PLAN.id,
        cycle: 'MONTHLY',
        priceLabel: '₹199',
        busy: false,
        serverFieldErrors: { referenceNumber: 'Invalid UTR reference' },
        onSubmitOffline: noopAsync,
      }),
    );
    expect(billingHtml).toContain('noValidate=""');
    expect(billingHtml).toContain('Invalid UTR reference');

    const profileHtml = renderToStaticMarkup(
      createElement(ShopProfileSection, {
        shop: SAMPLE_SHOP,
        busy: false,
        serverFieldErrors: { 'address.pinCode': 'Enter a valid 6-digit PIN code' },
        onSaveProfile: noopAsync,
        onUploadLogo: noopAsync,
        onRemoveLogo: noopAsync,
      }),
    );
    expect(profileHtml).toContain('Enter a valid 6-digit PIN code');
    expect(profileHtml).toContain('aria-invalid="true"');

    const onboardingHtml = renderToStaticMarkup(
      createElement(ShopOnboardingForm, {
        title: 'Create',
        busy: false,
        error: 'Slug already taken',
        serverFieldErrors: { slug: 'Choose another slug' },
        onSubmit: noopAsync,
      }),
    );
    expect(onboardingHtml).toContain('Slug already taken');
    expect(onboardingHtml).toContain('Choose another slug');
  });

  it('renders modal errors inside AdminRejectPaymentDialog, AdminPlatformStaffDialog, and ShopDangerZone', () => {
    const rejectHtml = renderToStaticMarkup(
      createElement(AdminRejectPaymentDialog, {
        payment: PAYMENT,
        busy: false,
        error: 'Only pending payments can be rejected',
        onConfirm: noopAsync,
        onClose: () => undefined,
      }),
    );
    expect(rejectHtml).toContain('noValidate=""');
    expect(rejectHtml).toContain('Only pending payments can be rejected');

    const roleHtml = renderToStaticMarkup(
      createElement(AdminPlatformStaffDialog, {
        staff: {
          id: 'ps_1',
          userId: 'u_1',
          email: 'staff@palnadu.dev',
          name: 'Ops Staff',
          userActive: true,
          accessActive: true,
          roleId: 'role_support',
          roleKey: 'SUPPORT_ADMIN',
          roleName: 'Support Admin',
          isSystemRole: true,
          isEnvSuperAdmin: false,
          createdAt: '2026-12-12T00:00:00.000Z',
          updatedAt: '2026-12-12T00:00:00.000Z',
        },
        roleOptions: [{ value: 'role_support', label: 'Support Admin (System)' }],
        busy: false,
        error: 'Cannot demote last super admin',
        onSubmit: noopAsync,
        onClose: () => undefined,
      }),
    );
    expect(roleHtml).toContain('Cannot demote last super admin');

    const dangerHtml = renderToStaticMarkup(
      createElement(ShopDangerZone, {
        shop: SAMPLE_SHOP,
        busy: false,
        error: 'Active requests remain',
        onArchiveToggle: async () => undefined,
        onDeleteShop: noopAsync,
      }),
    );
    expect(dangerHtml).toContain('<dialog');
  });
});
