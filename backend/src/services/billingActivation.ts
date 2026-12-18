import {
  computeSubscriptionRenewalWindow,
  resolveEffectiveOwnerSubscriptionStatus,
} from '@printdesk/contracts';
import {
  createConflictError,
  type BillingInvoiceRecord,
  type BillingInvoiceRepository,
  type BillingPaymentRecord,
  type BillingPaymentRepository,
  type OwnerSubscriptionRecord,
  type OwnerSubscriptionRepository,
} from '@printdesk/server-core';
import type { AuthRepositories } from '../repositories/interfaces.js';
import { recordBillingAudit } from './billingMappers.js';

export interface BillingActivationDeps {
  paymentRepos: BillingPaymentRepository;
  invoiceRepos: BillingInvoiceRepository;
  subscriptionRepos: OwnerSubscriptionRepository;
  authRepos: Pick<AuthRepositories, 'recordAudit'>;
}

export interface ActivateBillingPaymentInput {
  payment: BillingPaymentRecord;
  razorpayPaymentId?: string | null;
  verifiedAt: Date;
  verifiedByUserId?: string | null;
  actorRole?: string | null;
  actorScope?: 'PLATFORM' | 'SHOP' | 'SYSTEM' | null;
  auditAction: string;
}

export interface ActivateBillingPaymentResult {
  payment: BillingPaymentRecord;
  invoice: BillingInvoiceRecord | null;
  subscription: OwnerSubscriptionRecord;
  alreadyActivated: boolean;
}

/**
 * Transitions a pending/initiated billing payment to SUCCEEDED, issues a sequential receipt,
 * and activates or extends the owner subscription using the payment's locked price snapshot.
 */
export async function activateBillingPayment(
  deps: BillingActivationDeps,
  input: ActivateBillingPaymentInput,
): Promise<ActivateBillingPaymentResult> {
  const { payment } = input;
  if (payment.status === 'SUCCEEDED') {
    const [invoice, subscription] = await Promise.all([
      payment.invoiceId ? deps.invoiceRepos.findById(payment.invoiceId) : Promise.resolve(null),
      deps.subscriptionRepos.ensureTrialForOwner(payment.ownerUserId, input.verifiedAt),
    ]);
    return { payment, invoice, subscription, alreadyActivated: true };
  }

  if (payment.status === 'FAILED' || payment.status === 'REJECTED') {
    throw createConflictError('Cannot activate a failed or rejected payment');
  }

  if (input.razorpayPaymentId) {
    const duplicate = await deps.paymentRepos.findByRazorpayPaymentId(input.razorpayPaymentId);
    if (duplicate && duplicate.id !== payment.id) {
      throw createConflictError('Razorpay payment ID has already been applied to another payment');
    }
  }

  const receiptNumber =
    payment.receiptNumber ?? (await deps.invoiceRepos.nextReceiptNumber(input.verifiedAt));

  const marked = await deps.paymentRepos.markSucceededAtomically({
    paymentId: payment.id,
    razorpayPaymentId: input.razorpayPaymentId ?? payment.razorpayPaymentId,
    receiptNumber,
    verifiedAt: input.verifiedAt,
    verifiedByUserId: input.verifiedByUserId ?? null,
  });

  if (!marked) {
    const latest = await deps.paymentRepos.findById(payment.id);
    if (latest?.status === 'SUCCEEDED') {
      const [invoice, subscription] = await Promise.all([
        latest.invoiceId ? deps.invoiceRepos.findById(latest.invoiceId) : Promise.resolve(null),
        deps.subscriptionRepos.ensureTrialForOwner(latest.ownerUserId, input.verifiedAt),
      ]);
      return { payment: latest, invoice, subscription, alreadyActivated: true };
    }
    throw createConflictError('Payment status changed concurrently before activation');
  }

  const currentSub = await deps.subscriptionRepos.ensureTrialForOwner(
    marked.ownerUserId,
    input.verifiedAt,
  );
  const effectiveStatus = resolveEffectiveOwnerSubscriptionStatus(
    currentSub,
    input.verifiedAt.getTime(),
  );
  const { periodStart, periodEnd } = computeSubscriptionRenewalWindow({
    currentStatus: effectiveStatus,
    currentPeriodEnd: currentSub.currentPeriodEnd,
    cycle: marked.billingCycle,
    now: input.verifiedAt,
  });

  const updatedSub =
    (await deps.subscriptionRepos.updateForOwner(marked.ownerUserId, {
      planId: marked.planId,
      planCode: marked.planCode,
      planName: marked.planName,
      status: 'ACTIVE',
      billingCycle: marked.billingCycle,
      lockedPriceMinor: marked.amountMinor,
      maxShopsPerOwner: marked.maxShopsPerOwner,
      maxStaffPerOwner: marked.maxStaffPerOwner,
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      actorUserId: input.verifiedByUserId ?? marked.ownerUserId,
    })) ?? currentSub;

  const updatedInvoice = marked.invoiceId
    ? await deps.invoiceRepos.markPaidAtomically({
        invoiceId: marked.invoiceId,
        receiptNumber,
        periodStart,
        periodEnd,
        paidAt: input.verifiedAt,
      })
    : null;

  await recordBillingAudit(deps.authRepos, {
    actorUserId: input.verifiedByUserId ?? marked.ownerUserId,
    actorRole: input.actorRole ?? null,
    actorScope: input.actorScope ?? null,
    action: input.auditAction,
    targetType: 'OWNER_SUBSCRIPTION',
    targetId: marked.ownerUserId,
  });

  return {
    payment: marked,
    invoice: updatedInvoice,
    subscription: updatedSub,
    alreadyActivated: false,
  };
}
