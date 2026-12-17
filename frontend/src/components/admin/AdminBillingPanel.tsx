'use client';

import { useState } from 'react';
import { PAYMENT_STATUSES, type BillingPaymentDto, type PaymentStatus } from '@printdesk/contracts';
import { useAdminBilling } from '../../hooks/useAdminBilling';
import { formatInrFromMinor } from '../../lib/formatting';
import { BillingInvoiceDialog } from '../billing/BillingInvoiceDialog';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SelectField } from '../ui/SelectField';
import { SkeletonList } from '../ui/Skeleton';
import { StatusBanner } from '../ui/StatusBanner';
import { TabList } from '../ui/TabList';
import { AdminInvoicesCard } from './AdminInvoicesCard';
import { AdminPaymentConfigCard } from './AdminPaymentConfigCard';
import { AdminPaymentsCard } from './AdminPaymentsCard';
import { AdminRejectPaymentDialog } from './AdminRejectPaymentDialog';

/** Super Admin payments queue (manual offline verification) and invoice ledger tab. */
export function AdminBillingPanel() {
  const billing = useAdminBilling(true);
  const [approveTarget, setApproveTarget] = useState<BillingPaymentDto | null>(null);
  const [rejectTarget, setRejectTarget] = useState<BillingPaymentDto | null>(null);
  const bannerErr = billing.error ?? billing.loadError;
  const hasSubViewData =
    (billing.subView === 'payments' && billing.paymentsPagination !== null) ||
    (billing.subView === 'invoices' && billing.invoicesPagination !== null) ||
    (billing.subView === 'config' && billing.config !== null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabList
          label="Admin billing sections"
          variant="solid"
          size="sm"
          value={billing.subView}
          onChange={billing.setSubView}
          items={[
            { value: 'payments', label: 'Payments & Approvals' },
            { value: 'invoices', label: 'Invoices & Receipts' },
            { value: 'config', label: 'Payment Configuration' },
          ]}
        />
        {billing.subView === 'payments' && (
          <SelectField
            id="admin-payment-status-filter"
            label="Filter by status"
            labelHidden
            value={billing.statusFilter}
            onChange={(e) => billing.setStatusFilter(e.target.value as PaymentStatus | '')}
            options={[
              { value: '', label: 'All statuses' },
              ...PAYMENT_STATUSES.map((s) => ({ value: s, label: s })),
            ]}
          />
        )}
      </div>
      {bannerErr && <StatusBanner tone="error" message={bannerErr} />}
      {billing.notice && !bannerErr && <StatusBanner tone="success" message={billing.notice} />}
      {billing.loading && !hasSubViewData ? (
        <SkeletonList label="Loading billing records..." rows={5} />
      ) : billing.subView === 'payments' ? (
        <AdminPaymentsCard
          payments={billing.payments}
          pagination={billing.paymentsPagination}
          search={billing.search}
          hasActiveFilters={billing.statusFilter !== ''}
          onClearFilters={() => billing.setStatusFilter('')}
          busy={billing.busy || billing.loading}
          onSearchChange={billing.setSearch}
          onPageChange={billing.setPaymentsPage}
          onApprove={(p) => (billing.clearError(), setApproveTarget(p))}
          onReject={(p) => (billing.clearError(), setRejectTarget(p))}
          onViewInvoice={(id) => void billing.openInvoice(id)}
        />
      ) : billing.subView === 'invoices' ? (
        <AdminInvoicesCard
          invoices={billing.invoices}
          pagination={billing.invoicesPagination}
          search={billing.search}
          busy={billing.busy || billing.loading}
          onSearchChange={billing.setSearch}
          onPageChange={billing.setInvoicesPage}
          onViewInvoice={(id) => void billing.openInvoice(id)}
        />
      ) : (
        <AdminPaymentConfigCard config={billing.config} />
      )}
      <ConfirmDialog
        open={approveTarget !== null}
        title="Approve offline payment?"
        description={
          approveTarget
            ? `Confirm ${formatInrFromMinor(approveTarget.amountMinor)} from ${approveTarget.ownerEmail ?? 'owner'} (Ref: ${approveTarget.referenceNumber ?? '—'}). Activates or renews immediately.`
            : ''
        }
        confirmLabel="Approve & Activate"
        confirmTone="primary"
        busy={billing.busy}
        error={approveTarget ? billing.error : null}
        onConfirm={() => {
          if (!approveTarget) return;
          void billing
            .decidePayment(approveTarget.id, { decision: 'APPROVE' })
            .then((ok) => ok && setApproveTarget(null));
        }}
        onClose={() => setApproveTarget(null)}
      />
      <AdminRejectPaymentDialog
        payment={rejectTarget}
        busy={billing.busy}
        error={rejectTarget ? billing.error : null}
        onConfirm={(id, reason) =>
          billing.decidePayment(id, { decision: 'REJECT', rejectionReason: reason })
        }
        onClose={() => setRejectTarget(null)}
      />
      <BillingInvoiceDialog invoice={billing.selectedInvoice} onClose={billing.closeInvoice} />
    </div>
  );
}
