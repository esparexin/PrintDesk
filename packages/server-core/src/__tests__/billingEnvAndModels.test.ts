import { describe, expect, it, vi } from 'vitest';
import { hashWithSecret } from '../crypto.js';
import { parseRazorpayEnv } from '../env.js';
import {
  BillingCounterModel,
  BillingInvoiceModel,
  BillingPaymentModel,
} from '../persistence/models/index.js';
import { createRazorpayClient } from '../razorpay.js';

describe('Phase 10.5A Razorpay env, signature verification, and Mongoose billing models', () => {
  it('parses Razorpay env safely and rejects partial credentials', () => {
    expect(parseRazorpayEnv({})).toEqual({
      configured: false,
      webhookConfigured: false,
      keyId: null,
      keySecret: null,
      webhookSecret: null,
    });

    expect(() => parseRazorpayEnv({ RAZORPAY_KEY_ID: 'rzp_test_123' })).toThrow();

    const full = parseRazorpayEnv({
      RAZORPAY_KEY_ID: 'rzp_test_123',
      RAZORPAY_KEY_SECRET: 'secret_value_for_test_only',
      RAZORPAY_WEBHOOK_SECRET: 'webhook_secret_test',
    });
    expect(full.configured).toBe(true);
    expect(full.webhookConfigured).toBe(true);
    expect(full.keyId).toBe('rzp_test_123');
  });

  it('creates Razorpay orders and verifies checkout/webhook HMAC signatures in constant time', async () => {
    const fetchSpy = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: 'order_RzpTest001',
            amount: 29900,
            currency: 'INR',
            receipt: 'INV-2026-0001',
            status: 'created',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    );
    const env = parseRazorpayEnv({
      RAZORPAY_KEY_ID: 'rzp_test_key',
      RAZORPAY_KEY_SECRET: 'rzp_test_secret_1234',
      RAZORPAY_WEBHOOK_SECRET: 'rzp_webhook_secret_1234',
    });
    const client = createRazorpayClient(env, fetchSpy as unknown as typeof fetch);

    const order = await client.createOrder({
      amountMinor: 29900,
      currency: 'INR',
      receipt: 'INV-2026-0001',
    });
    expect(order.id).toBe('order_RzpTest001');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const validCheckoutSig = hashWithSecret(
      'order_RzpTest001|pay_RzpTest009',
      'rzp_test_secret_1234',
    );
    expect(
      client.verifyCheckoutSignature({
        razorpayOrderId: 'order_RzpTest001',
        razorpayPaymentId: 'pay_RzpTest009',
        razorpaySignature: validCheckoutSig,
      }),
    ).toBe(true);
    expect(
      client.verifyCheckoutSignature({
        razorpayOrderId: 'order_RzpTest001',
        razorpayPaymentId: 'pay_RzpTest009',
        razorpaySignature: '0'.repeat(64),
      }),
    ).toBe(false);

    const webhookPayload = JSON.stringify({ event: 'payment.captured', payload: {} });
    const validWebhookSig = hashWithSecret(webhookPayload, 'rzp_webhook_secret_1234');
    expect(client.verifyWebhookSignature(webhookPayload, validWebhookSig)).toBe(true);
    expect(client.verifyWebhookSignature(webhookPayload, 'tampered_sig')).toBe(false);
  });

  it('registers BillingCounter, BillingPayment, and BillingInvoice schemas with duplicate indexes', () => {
    expect(BillingCounterModel.modelName).toBe('BillingCounter');
    expect(BillingPaymentModel.modelName).toBe('BillingPayment');
    expect(BillingInvoiceModel.modelName).toBe('BillingInvoice');
    expect(BillingPaymentModel.schema.indexes().some(([k]) => k['razorpayPaymentId'] === 1)).toBe(
      true,
    );
    expect(BillingInvoiceModel.schema.indexes().some(([k]) => k['invoiceNumber'] === 1)).toBe(true);
  });
});
