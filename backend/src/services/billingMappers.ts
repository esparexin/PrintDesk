import type { BillingInvoiceDto, BillingPaymentDto } from '@printdesk/contracts';
import type { BillingInvoiceRecord, BillingPaymentRecord } from '@printdesk/server-core';
import type { AuthRepositories } from '../repositories/interfaces.js';

function pickChargeSnapshot(record: BillingPaymentRecord | BillingInvoiceRecord) {
  return {
    ownerUserId: record.ownerUserId,
    planId: record.planId,
    planCode: record.planCode,
    planName: record.planName,
    billingCycle: record.billingCycle,
    method: record.method,
    amountMinor: record.amountMinor,
    currency: record.currency,
  };
}

/** Maps persistent payment entity to the shared BillingPaymentDto contract. */
export function toBillingPaymentDto(record: BillingPaymentRecord): BillingPaymentDto {
  return {
    id: record.id,
    ...pickChargeSnapshot(record),
    ownerEmail: record.ownerEmail,
    status: record.status,
    maxShopsPerOwner: record.maxShopsPerOwner,
    maxStaffPerOwner: record.maxStaffPerOwner,
    razorpayOrderId: record.razorpayOrderId,
    razorpayPaymentId: record.razorpayPaymentId,
    offlineMode: record.offlineMode,
    referenceNumber: record.referenceNumber,
    notes: record.notes,
    rejectedReason: record.rejectedReason,
    invoiceId: record.invoiceId,
    invoiceNumber: record.invoiceNumber,
    receiptNumber: record.receiptNumber,
    submittedAt: record.submittedAt.toISOString(),
    verifiedAt: record.verifiedAt ? record.verifiedAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
  };
}

/** Maps persistent invoice entity to the shared BillingInvoiceDto contract. */
export function toBillingInvoiceDto(record: BillingInvoiceRecord): BillingInvoiceDto {
  return {
    id: record.id,
    ...pickChargeSnapshot(record),
    invoiceNumber: record.invoiceNumber,
    receiptNumber: record.receiptNumber,
    ownerEmail: record.ownerEmail,
    shopName: record.shopName,
    paymentId: record.paymentId,
    status: record.status,
    periodStart: record.periodStart ? record.periodStart.toISOString() : null,
    periodEnd: record.periodEnd ? record.periodEnd.toISOString() : null,
    issuedAt: record.issuedAt.toISOString(),
    paidAt: record.paidAt ? record.paidAt.toISOString() : null,
  };
}

/** Records a billing or subscription lifecycle event into persistent audit storage. */
export function recordBillingAudit(
  authRepos: Pick<AuthRepositories, 'recordAudit'>,
  input: {
    actorUserId?: string | null;
    actorRole?: string | null;
    actorScope?: 'PLATFORM' | 'SHOP' | 'SYSTEM' | null;
    action: string;
    targetType: 'BILLING_PAYMENT' | 'OWNER_SUBSCRIPTION';
    targetId: string;
  },
): Promise<void> {
  return authRepos.recordAudit({
    actorUserId: input.actorUserId ?? null,
    actorRole: input.actorRole ?? null,
    actorScope: input.actorScope ?? null,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
  });
}
