'use client';

import type { BillingPaymentDto } from '@printdesk/contracts';
import { useOwnerBilling } from '../../hooks/useOwnerBilling';
import { formatPaymentMethodRef, getPaymentStatusTone } from '../../lib/billingFormatting';
import { formatDisplayTimestamp, formatInrFromMinor } from '../../lib/formatting';
import { Button } from '../ui/Button';
import { DataTable, type DataTableColumn } from '../ui/DataTable';
import { EmptyState } from '../ui/EmptyState';
import { Panel } from '../ui/Panel';
import { SkeletonCard } from '../ui/Skeleton';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';
import { BillingCheckoutForm } from './BillingCheckoutForm';
import { BillingInvoiceDialog } from './BillingInvoiceDialog';

export interface OwnerBillingSectionProps {
  enabled: boolean;
  onSubscriptionUpdated: () => void;
}

/** Owner subscription renewal, payment history, and invoice/receipt viewer. */
export function OwnerBillingSection({ enabled, onSubscriptionUpdated }: OwnerBillingSectionProps) {
  const billing = useOwnerBilling({ enabled, onActivated: onSubscriptionUpdated });

  const columns: Array<DataTableColumn<BillingPaymentDto>> = [
    {
      key: 'date',
      header: 'Date',
      renderCell: (row) => (
        <span className="whitespace-nowrap">{formatDisplayTimestamp(row.submittedAt)}</span>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      renderCell: (row) => (
        <span>
          {row.planName} ({row.billingCycle})
        </span>
      ),
    },
    {
      key: 'method',
      header: 'Method & Ref',
      renderCell: (row) => (
        <span className="text-xs text-[var(--color-text-secondary)]">
          {formatPaymentMethodRef(row)}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      renderCell: (row) => (
        <span className="tabular-nums font-medium">{formatInrFromMinor(row.amountMinor)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5">
          <StatusBadge tone={getPaymentStatusTone(row.status)}>{row.status}</StatusBadge>
          {row.rejectedReason && (
            <span className="text-[11px] text-[var(--color-danger)]">{row.rejectedReason}</span>
          )}
        </div>
      ),
    },
    {
      key: 'invoice',
      header: 'Record',
      align: 'right',
      renderCell: (row) =>
        row.invoiceId ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={billing.busy}
            onClick={() => void billing.openInvoice(row.invoiceId!)}
          >
            {row.receiptNumber ? 'Receipt' : 'Invoice'}
          </Button>
        ) : (
          <span className="text-xs text-[var(--color-text-secondary)]">—</span>
        ),
    },
  ];

  return (
    <Panel>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              Subscription Renewal &amp; Billing History
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Renew monthly or yearly. Plan price updates apply only to future renewals.
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={billing.refresh}>
            Refresh
          </Button>
        </div>

        {(billing.error || billing.loadError) && (
          <StatusBanner tone="error" message={(billing.error ?? billing.loadError) as string} />
        )}
        {billing.notice && !billing.error && (
          <StatusBanner tone="success" message={billing.notice} />
        )}

        {billing.loading && !billing.overview ? (
          <SkeletonCard label="Loading subscription plans and payment history..." rows={4} />
        ) : billing.overview ? (
          <>
            <BillingCheckoutForm
              plans={billing.overview.plans ?? []}
              razorpayEnabled={Boolean(billing.overview.razorpayEnabled)}
              busy={billing.busy}
              serverFieldErrors={billing.fieldErrors}
              onPayRazorpay={billing.payWithRazorpay}
              onSubmitOffline={billing.submitOffline}
            />
            {(billing.overview.payments ?? []).length === 0 ? (
              <EmptyState
                title="No payments recorded yet"
                description="Completed Razorpay payments and submitted offline transfers appear here with downloadable invoices."
              />
            ) : (
              <DataTable
                caption="Owner payment history"
                columns={columns}
                rows={billing.overview.payments ?? []}
                getRowKey={(r) => r.id}
                framed
              />
            )}
          </>
        ) : null}
      </div>
      <BillingInvoiceDialog invoice={billing.selectedInvoice} onClose={billing.closeInvoice} />
    </Panel>
  );
}
