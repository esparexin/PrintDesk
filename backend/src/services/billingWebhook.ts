import type { RazorpayWebhookResponse } from '@printdesk/contracts';
import {
  createServiceUnavailableError,
  createUnauthorizedError,
  createValidationError,
  type BillingInvoiceRepository,
  type BillingPaymentRepository,
  type OwnerSubscriptionRepository,
  type RazorpayGateway,
} from '@printdesk/server-core';
import type { AuthRepositories } from '../repositories/interfaces.js';
import { activateBillingPayment } from './billingActivation.js';
import { recordBillingAudit } from './billingMappers.js';

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        error_description?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
        amount?: number;
        currency?: string;
      };
    };
  };
}

export interface BillingWebhookDeps {
  paymentRepos: BillingPaymentRepository;
  invoiceRepos: BillingInvoiceRepository;
  subscriptionRepos: OwnerSubscriptionRepository;
  authRepos: Pick<AuthRepositories, 'recordAudit'>;
  razorpay: RazorpayGateway;
  now: () => Date;
}

/** Verifies and processes signed Razorpay webhook notifications idempotently. */
export async function processRazorpayWebhook(
  deps: BillingWebhookDeps,
  rawBody: Buffer,
  signatureHeader: string | undefined,
): Promise<RazorpayWebhookResponse> {
  if (!deps.razorpay.isWebhookConfigured()) {
    throw createServiceUnavailableError(
      'Razorpay webhook secret is not configured',
      'Razorpay webhook verification is not configured',
    );
  }
  const rawPayload = rawBody.toString('utf8');
  if (!signatureHeader || !deps.razorpay.verifyWebhookSignature(rawPayload, signatureHeader)) {
    throw createUnauthorizedError('Invalid Razorpay webhook signature');
  }

  let parsed: RazorpayWebhookPayload;
  try {
    parsed = JSON.parse(rawPayload) as RazorpayWebhookPayload;
  } catch {
    throw createValidationError('Invalid Razorpay webhook JSON payload');
  }

  const event = parsed.event ?? '';
  const paymentEntity = parsed.payload?.payment?.entity;
  const orderEntity = parsed.payload?.order?.entity;
  const razorpayOrderId = paymentEntity?.order_id ?? orderEntity?.id;
  if (!razorpayOrderId) {
    return { received: true, ignored: true };
  }

  const payment = await deps.paymentRepos.findByRazorpayOrderId(razorpayOrderId);
  if (!payment || payment.method !== 'RAZORPAY') {
    return { received: true, ignored: true };
  }

  if (event === 'payment.captured' || event === 'order.paid') {
    const gatewayAmount = paymentEntity?.amount ?? orderEntity?.amount;
    const gatewayCurrency = paymentEntity?.currency ?? orderEntity?.currency;
    if (
      (gatewayAmount !== undefined && gatewayAmount !== payment.amountMinor) ||
      (gatewayCurrency !== undefined && gatewayCurrency !== payment.currency)
    ) {
      await recordBillingAudit(deps.authRepos, {
        actorUserId: payment.ownerUserId,
        action: 'BILLING_RAZORPAY_WEBHOOK_AMOUNT_MISMATCH',
        targetType: 'BILLING_PAYMENT',
        targetId: payment.id,
      });
      throw createValidationError('Webhook payment amount or currency mismatch');
    }

    const activated = await activateBillingPayment(deps, {
      payment,
      razorpayPaymentId: paymentEntity?.id ?? null,
      verifiedAt: deps.now(),
      auditAction: 'BILLING_RAZORPAY_WEBHOOK_CAPTURED',
    });
    return { received: true, paymentId: activated.payment.id };
  }

  if (event === 'payment.failed' && payment.status === 'INITIATED') {
    const reason = paymentEntity?.error_description?.slice(0, 240) || 'Payment failed at Razorpay';
    const failed = await deps.paymentRepos.markFailedAtomically(payment.id, reason);
    if (failed) {
      if (failed.invoiceId) {
        await deps.invoiceRepos.markVoid(failed.invoiceId);
      }
      await recordBillingAudit(deps.authRepos, {
        actorUserId: failed.ownerUserId,
        action: 'BILLING_RAZORPAY_WEBHOOK_FAILED',
        targetType: 'BILLING_PAYMENT',
        targetId: failed.id,
      });
    }
    return { received: true, paymentId: payment.id };
  }

  return { received: true, ignored: true };
}
