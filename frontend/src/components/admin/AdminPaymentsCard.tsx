'use client';

import type { BillingPaymentDto, PaginationMeta } from '@printdesk/contracts';
import { formatInrFromMinor } from '../../lib/formatting';
import { formatPaymentMethodRef, getPaymentStatusTone } from '../../lib/billingFormatting';
import type { DataTableColumn } from '../ui/DataTable';
import { RowActions } from '../ui/RowActions';
import { StatusBadge } from '../ui/StatusBadge';
import { AdminTableCard } from './AdminTableCard';

export interface AdminPaymentsCardProps {
  payments: BillingPaymentDto[];
  pagination: PaginationMeta | null;
  search: string;
  hasActiveFilters?: boolean | undefined;
  onClearFilters?: (() => void) | undefined;
  busy: boolean;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onApprove: (payment: BillingPaymentDto) => void;
  onReject: (payment: BillingPaymentDto) => void;
  onViewInvoice: (invoiceId: string) => void;
}

/** Searchable paginated platform payments table with offline approval/rejection actions. */
export function AdminPaymentsCard({
  payments,
  pagination,
  search,
  hasActiveFilters = false,
  onClearFilters,
  busy,
  onSearchChange,
  onPageChange,
  onApprove,
  onReject,
  onViewInvoice,
}: AdminPaymentsCardProps) {
  const columns: Array<DataTableColumn<BillingPaymentDto>> = [
    { key: 'owner', header: 'Owner', renderCell: (r) => r.ownerEmail ?? r.ownerUserId },
    { key: 'plan', header: 'Plan', renderCell: (r) => `${r.planName} (${r.billingCycle})` },
    { key: 'ref', header: 'Method & Ref', renderCell: (r) => formatPaymentMethodRef(r) },
    { key: 'amt', header: 'Amount', renderCell: (r) => formatInrFromMinor(r.amountMinor) },
    {
      key: 'status',
      header: 'Status',
      renderCell: (r) => (
        <StatusBadge tone={getPaymentStatusTone(r.status)}>{r.status}</StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      renderCell: (r) => {
        const pending = r.method === 'OFFLINE' && r.status === 'PENDING_VERIFICATION';
        return (
          <RowActions
            items={[
              ...(pending
                ? [
                    {
                      label: 'Approve',
                      variant: 'primary' as const,
                      disabled: busy,
                      onClick: () => onApprove(r),
                    },
                    {
                      label: 'Reject',
                      variant: 'danger' as const,
                      disabled: busy,
                      onClick: () => onReject(r),
                    },
                  ]
                : []),
              ...(r.invoiceId
                ? [
                    {
                      label: 'Invoice',
                      variant: 'secondary' as const,
                      disabled: busy,
                      onClick: () => onViewInvoice(r.invoiceId!),
                    },
                  ]
                : []),
            ]}
          />
        );
      },
    },
  ];

  return (
    <AdminTableCard
      caption="Platform payments"
      columns={columns}
      rows={payments}
      getRowKey={(r) => r.id}
      emptyTitle="No payments found"
      emptyDescription="Razorpay transactions and manual offline payment submissions appear here."
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
      search={{
        label: 'Search payments',
        placeholder: 'Search owner email, UTR reference, order or receipt...',
        value: search,
        onChange: onSearchChange,
      }}
      pagination={pagination}
      onPageChange={onPageChange}
      busy={busy}
    />
  );
}
