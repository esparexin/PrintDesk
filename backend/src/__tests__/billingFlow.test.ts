import {
  BILLING_ROUTES,
  type AdminBillingConfigDto,
  type BillingInvoiceDto,
  type BillingInvoiceListResponse,
  type BillingPaymentDto,
  type CreateRazorpayOrderResponse,
  type OwnerBillingOverviewResponse,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { signInTestUser } from './authHarness.js';
import {
  createRzpOrder,
  setupBillingPlanAndShop,
  signBillingHmac,
  TEST_RAZORPAY_KEY_SECRET,
  TEST_RAZORPAY_WEBHOOK_SECRET,
  verifyRzpCheckout,
} from './billingTestHelper.js';
import { invokeApp } from './httpHelper.js';

describe('Phase 10.5B Razorpay checkout, webhooks idempotency, and invoices', () => {
  it('verifies Razorpay checkout idempotently, generates receipt/invoice, and rejects tampered signatures', async () => {
    const { h, admin, owner, plan } = await setupBillingPlanAndShop();
    const orderRes = await createRzpOrder(h.app, owner, plan.id);
    expect(orderRes.status).toBe(201);
    const order = orderRes.json<CreateRazorpayOrderResponse>();
    expect(order.amountMinor).toBe(49_900);

    const rzpPaymentId = 'pay_rzp_live_1001';
    const badVerify = await verifyRzpCheckout(h.app, owner, {
      paymentId: order.paymentId,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: 'deadbeef'.repeat(8),
    });
    expect(badVerify.status).toBe(400);

    const validSignature = signBillingHmac(
      TEST_RAZORPAY_KEY_SECRET,
      `${order.razorpayOrderId}|${rzpPaymentId}`,
    );
    const verifyRes = await verifyRzpCheckout(h.app, owner, {
      paymentId: order.paymentId,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: validSignature,
    });
    expect(verifyRes.status).toBe(200);
    const paid = verifyRes.json<BillingPaymentDto>();
    expect(paid.status).toBe('SUCCEEDED');
    expect(paid.receiptNumber).toMatch(/^RCPT-\d{6}-\d{4}$/);

    const overviewAfterFirst = await invokeApp(h.app, 'GET', BILLING_ROUTES.overview, {
      headers: { cookie: owner.cookie },
    });
    const firstEnd =
      overviewAfterFirst.json<OwnerBillingOverviewResponse>().subscription?.currentPeriodEnd;
    expect(firstEnd).toBeTruthy();

    // Replaying payment notification via signed webhook must be strictly idempotent
    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: rzpPaymentId,
            order_id: order.razorpayOrderId,
            amount: 49_900,
            currency: 'INR',
          },
        },
      },
    });
    const badWebhook = await invokeApp(h.app, 'POST', BILLING_ROUTES.razorpayWebhook, {
      headers: { 'x-razorpay-signature': '0'.repeat(64) },
      body: webhookPayload,
    });
    expect(badWebhook.status).toBe(401);

    const webhookRes = await invokeApp(h.app, 'POST', BILLING_ROUTES.razorpayWebhook, {
      headers: {
        'x-razorpay-signature': signBillingHmac(TEST_RAZORPAY_WEBHOOK_SECRET, webhookPayload),
      },
      body: webhookPayload,
    });
    expect(webhookRes.status).toBe(200);

    const overviewAfterReplay = await invokeApp(h.app, 'GET', BILLING_ROUTES.overview, {
      headers: { cookie: owner.cookie },
    });
    const replaySub = overviewAfterReplay.json<OwnerBillingOverviewResponse>().subscription!;
    expect(replaySub.status).toBe('ACTIVE');
    expect(replaySub.currentPeriodEnd).toBe(firstEnd);

    const otherOwner = await signInTestUser(h.app, h.sentOtps, 'stranger@printshop.test');
    const forbiddenInv = await invokeApp(
      h.app,
      'GET',
      BILLING_ROUTES.invoiceDetail.replace(':invoiceId', order.invoiceId),
      { headers: { cookie: otherOwner.cookie } },
    );
    expect(forbiddenInv.status).toBe(403);

    const ownerInv = await invokeApp(
      h.app,
      'GET',
      BILLING_ROUTES.invoiceDetail.replace(':invoiceId', order.invoiceId),
      { headers: { cookie: owner.cookie } },
    );
    expect(ownerInv.status).toBe(200);
    expect(ownerInv.json<BillingInvoiceDto>().status).toBe('PAID');
    expect(ownerInv.json<BillingInvoiceDto>().receiptNumber).toBe(paid.receiptNumber);

    const adminInv = await invokeApp(h.app, 'GET', BILLING_ROUTES.adminInvoices, {
      headers: { cookie: admin.cookie },
    });
    expect(adminInv.status).toBe(200);
    expect(adminInv.json<BillingInvoiceListResponse>().items).toHaveLength(1);

    const ownerCfg = await invokeApp(h.app, 'GET', BILLING_ROUTES.adminConfig, {
      headers: { cookie: owner.cookie },
    });
    expect(ownerCfg.status).toBe(403);

    const adminCfg = await invokeApp(h.app, 'GET', BILLING_ROUTES.adminConfig, {
      headers: { cookie: admin.cookie },
    });
    expect(adminCfg.status).toBe(200);
    expect(adminCfg.json<AdminBillingConfigDto>()).toEqual({
      razorpayCheckoutConfigured: true,
      razorpayWebhookConfigured: true,
      razorpayMode: 'test',
      webhookPath: BILLING_ROUTES.razorpayWebhook,
      manualOfflineEnabled: true,
    });
  });
});
