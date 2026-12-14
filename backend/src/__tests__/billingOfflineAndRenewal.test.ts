import {
  ADMIN_ROUTES,
  BILLING_CYCLE_DAYS,
  BILLING_ROUTES,
  SHOP_ROUTES,
  type BillingPaymentDto,
  type BillingPaymentListResponse,
  type CreateRazorpayOrderResponse,
  type OwnerBillingOverviewResponse,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { signInTestUser } from './authHarness.js';
import {
  createRzpOrder,
  setupBillingPlanAndShop,
  signBillingHmac,
  submitOfflineCharge,
  TEST_RAZORPAY_WEBHOOK_SECRET,
} from './billingTestHelper.js';
import { invokeApp } from './httpHelper.js';

describe('Phase 10.5B webhook recovery, offline approval/rejection, and price isolation', () => {
  it('activates expired subscription via webhook, preserves mid-cycle prices, and decides offline claims', async () => {
    const { h, shop, plan } = await setupBillingPlanAndShop();
    h.advanceMs(31 * 86_400_000);
    const blockedPublic = await invokeApp(
      h.app,
      'GET',
      SHOP_ROUTES.publicBySlug.replace(':shopSlug', shop.slug),
    );
    expect(blockedPublic.status).toBe(200);
    expect(blockedPublic.json<{ acceptingOrders?: boolean }>().acceptingOrders).toBe(false);

    const admin = await signInTestUser(h.app, h.sentOtps, 'founder@palnadu.dev');
    const owner = await signInTestUser(h.app, h.sentOtps, 'owner@printshop.test');

    const orderRes = await createRzpOrder(h.app, owner, plan.id);
    expect(orderRes.status).toBe(201);
    const order = orderRes.json<CreateRazorpayOrderResponse>();
    const webhookBody = JSON.stringify({
      event: 'order.paid',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_webhook_only',
            order_id: order.razorpayOrderId,
            amount: 49_900,
            currency: 'INR',
          },
        },
      },
    });
    const hookRes = await invokeApp(h.app, 'POST', BILLING_ROUTES.razorpayWebhook, {
      headers: {
        'x-razorpay-signature': signBillingHmac(TEST_RAZORPAY_WEBHOOK_SECRET, webhookBody),
      },
      body: webhookBody,
    });
    expect(hookRes.status).toBe(200);
    expect(hookRes.json<{ received: boolean; paymentId?: string }>().paymentId).toBe(
      order.paymentId,
    );

    const unblockedPublic = await invokeApp(
      h.app,
      'GET',
      SHOP_ROUTES.publicBySlug.replace(':shopSlug', shop.slug),
    );
    expect(unblockedPublic.status).toBe(200);
    expect(unblockedPublic.json<{ acceptingOrders?: boolean }>().acceptingOrders).toBeUndefined();

    const beforeOverview = await invokeApp(h.app, 'GET', BILLING_ROUTES.overview, {
      headers: { cookie: owner.cookie },
    });
    const beforeSub = beforeOverview.json<OwnerBillingOverviewResponse>().subscription!;
    expect(beforeSub.lockedPriceMinor).toBe(49_900);

    const priceEdit = await invokeApp(
      h.app,
      'PATCH',
      ADMIN_ROUTES.planById.replace(':planId', plan.id),
      {
        headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
        body: { monthlyPriceMinor: 79_900, yearlyPriceMinor: 799_900 },
      },
    );
    expect(priceEdit.status).toBe(200);

    const midOverview = await invokeApp(h.app, 'GET', BILLING_ROUTES.overview, {
      headers: { cookie: owner.cookie },
    });
    expect(midOverview.json<OwnerBillingOverviewResponse>().subscription!.lockedPriceMinor).toBe(
      49_900,
    );
    expect(midOverview.json<OwnerBillingOverviewResponse>().subscription!.currentPeriodEnd).toBe(
      beforeSub.currentPeriodEnd,
    );

    const rejectedSubmit = await submitOfflineCharge(h.app, owner, {
      planId: plan.id,
      billingCycle: 'MONTHLY',
      offlineMode: 'UPI',
      referenceNumber: 'UTR-BAD-0001',
    });
    expect(rejectedSubmit.status).toBe(201);
    const badPay = rejectedSubmit.json<BillingPaymentDto>();
    expect(badPay.amountMinor).toBe(79_900);

    const rejectDecision = await invokeApp(
      h.app,
      'POST',
      BILLING_ROUTES.adminOfflineDecision.replace(':paymentId', badPay.id),
      {
        headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
        body: { decision: 'REJECT', rejectionReason: 'Bank reference not found' },
      },
    );
    expect(rejectDecision.status).toBe(200);
    expect(rejectDecision.json<BillingPaymentDto>().status).toBe('REJECTED');

    const approvedSubmit = await submitOfflineCharge(h.app, owner, {
      planId: plan.id,
      billingCycle: 'YEARLY',
      offlineMode: 'BANK_TRANSFER',
      referenceNumber: 'NEFT-VALID-9001',
    });
    expect(approvedSubmit.status).toBe(201);
    const goodPay = approvedSubmit.json<BillingPaymentDto>();
    expect(goodPay.amountMinor).toBe(799_900);

    const approveDecision = await invokeApp(
      h.app,
      'POST',
      BILLING_ROUTES.adminOfflineDecision.replace(':paymentId', goodPay.id),
      {
        headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
        body: { decision: 'APPROVE' },
      },
    );
    expect(approveDecision.status).toBe(200);
    expect(approveDecision.json<BillingPaymentDto>().status).toBe('SUCCEEDED');

    const afterRenewal = await invokeApp(h.app, 'GET', BILLING_ROUTES.overview, {
      headers: { cookie: owner.cookie },
    });
    const finalSub = afterRenewal.json<OwnerBillingOverviewResponse>().subscription!;
    expect(finalSub.lockedPriceMinor).toBe(799_900);
    expect(finalSub.billingCycle).toBe('YEARLY');
    expect(Date.parse(finalSub.currentPeriodEnd!) - Date.parse(beforeSub.currentPeriodEnd!)).toBe(
      BILLING_CYCLE_DAYS.YEARLY * 86_400_000,
    );

    const adminPayments = await invokeApp(h.app, 'GET', BILLING_ROUTES.adminPayments, {
      headers: { cookie: admin.cookie },
    });
    expect(adminPayments.json<BillingPaymentListResponse>().items).toHaveLength(3);
  });
});
