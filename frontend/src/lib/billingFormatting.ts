import {
  OFFLINE_PAYMENT_MODES,
  PAID_BILLING_CYCLES,
  type BillingInvoiceDto,
  type BillingPaymentDto,
  type InvoiceStatus,
  type OfflinePaymentMode,
  type PaidBillingCycle,
  type PaymentStatus,
} from '@printdesk/contracts';
import type { BadgeTone } from '../components/ui/StatusBadge';
import { formatDisplayTimestamp } from './formatting';

export const OFFLINE_MODE_LABELS: Record<OfflinePaymentMode, string> = {
  UPI: 'UPI Transfer',
  BANK_TRANSFER: 'Bank Transfer (NEFT / IMPS / RTGS)',
  CASH: 'Cash Deposit',
  OTHER: 'Other Manual Payment',
};

export const OFFLINE_PAYMENT_MODE_OPTIONS = OFFLINE_PAYMENT_MODES.map((m) => ({
  value: m,
  label: OFFLINE_MODE_LABELS[m],
}));

export const BILLING_CYCLE_OPTIONS = PAID_BILLING_CYCLES.map((opt) => ({
  value: opt,
  label: opt === 'MONTHLY' ? 'Monthly (30 days)' : 'Yearly (365 days)',
}));

export function formatPaymentMethodRef(
  row: Pick<
    BillingPaymentDto,
    'method' | 'razorpayPaymentId' | 'razorpayOrderId' | 'offlineMode' | 'referenceNumber'
  >,
): string {
  if (row.method === 'RAZORPAY') {
    return row.razorpayPaymentId ?? row.razorpayOrderId ?? 'Razorpay';
  }
  return `${row.offlineMode ?? 'OFFLINE'} · ${row.referenceNumber ?? '—'}`;
}

export function formatBillingCycleLabel(cycle: PaidBillingCycle): string {
  return cycle === 'YEARLY' ? 'Yearly (365 days)' : 'Monthly (30 days)';
}

export function getPaymentStatusTone(status: PaymentStatus): BadgeTone {
  if (status === 'SUCCEEDED') return 'success';
  if (status === 'PENDING_VERIFICATION' || status === 'INITIATED') return 'info';
  return 'danger';
}

export function getInvoiceStatusTone(status: InvoiceStatus): BadgeTone {
  if (status === 'PAID') return 'success';
  if (status === 'ISSUED') return 'info';
  return 'neutral';
}

export function formatInvoiceValidityWindow(invoice: BillingInvoiceDto): string {
  if (!invoice.periodStart || !invoice.periodEnd) {
    return invoice.status === 'VOID' ? 'Voided' : 'Pending payment verification';
  }
  return `${formatDisplayTimestamp(invoice.periodStart)} to ${formatDisplayTimestamp(invoice.periodEnd)}`;
}
