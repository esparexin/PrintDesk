import {
  canRolePerform,
  resolvePlanCyclePriceMinor,
  type OfflinePaymentMode,
  type PaidBillingCycle,
  type PaymentMethod,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  type BillingInvoiceRepository,
  type BillingPaymentRepository,
  type SubscriptionPlanRepository,
} from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';

export interface PrepareBillingChargeDeps {
  paymentRepos: BillingPaymentRepository;
  invoiceRepos: BillingInvoiceRepository;
  planRepos: SubscriptionPlanRepository;
  shopRepos: Pick<ShopRepositories, 'listMembershipsForUser'>;
  authRepos: Pick<AuthRepositories, 'findUserById'>;
  now: () => Date;
}

/** Validates owner shop eligibility and published plan status, then creates a locked payment and issued invoice. */
export async function preparePendingBillingCharge(
  deps: PrepareBillingChargeDeps,
  actorUserId: string,
  planId: string,
  billingCycle: PaidBillingCycle,
  method: PaymentMethod,
  extra?: {
    offlineMode?: OfflinePaymentMode;
    referenceNumber?: string;
    notes?: string | undefined;
  },
) {
  const [user, memberships, plan] = await Promise.all([
    deps.authRepos.findUserById(actorUserId),
    deps.shopRepos.listMembershipsForUser(actorUserId),
    deps.planRepos.findById(planId),
  ]);
  if (!user) throw createNotFoundError('Owner account not found');
  const owned = memberships.find((m) => canRolePerform(m.role, 'canManageBilling'));
  if (memberships.length > 0 && !owned) {
    throw createForbiddenError('Only shop owners can manage subscriptions and billing');
  }
  if (!owned) throw createConflictError('Register a shop before initiating a subscription payment');
  if (!plan) throw createNotFoundError('Subscription plan not found');
  if (plan.status !== 'PUBLISHED') {
    throw createConflictError('Only published subscription plans can be purchased');
  }

  const amountMinor = resolvePlanCyclePriceMinor(plan, billingCycle);
  const submittedAt = deps.now();
  const payment = await deps.paymentRepos.create({
    ownerUserId: actorUserId,
    ownerEmail: user.email,
    planId: plan.id,
    planCode: plan.code,
    planName: plan.name,
    billingCycle,
    method,
    status: method === 'RAZORPAY' ? 'INITIATED' : 'PENDING_VERIFICATION',
    amountMinor,
    maxShopsPerOwner: plan.maxShopsPerOwner,
    maxStaffPerOwner: plan.maxStaffPerOwner,
    offlineMode: extra?.offlineMode ?? null,
    referenceNumber: extra?.referenceNumber ?? null,
    notes: extra?.notes ?? null,
    submittedAt,
  });
  const invoice = await deps.invoiceRepos.createIssued({
    ownerUserId: actorUserId,
    ownerEmail: user.email,
    shopName: owned.shopName,
    paymentId: payment.id,
    planId: plan.id,
    planCode: plan.code,
    planName: plan.name,
    billingCycle,
    method,
    amountMinor,
    issuedAt: submittedAt,
  });
  const withInvoice =
    (await deps.paymentRepos.attachInvoice(payment.id, {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
    })) ?? payment;
  return { user, plan, invoice, payment: withInvoice };
}
