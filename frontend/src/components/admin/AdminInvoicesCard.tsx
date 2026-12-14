'use client';

import type { BillingInvoiceDto, PaginationMeta } from '@printdesk/contracts';
import { formatDisplayTimestamp, formatInrFromMinor } from '../../lib/formatting';
import { getInvoiceStatusTone } from '../../lib/billingFormatting';
import type { DataTableColumn } from '../ui/DataTable';
import { RowActions } from '../ui/RowActions';
import { StatusBadge } from '../ui/StatusBadge';
import { AdminTableCard } from './AdminTableCard';

export interface AdminInvoicesCardProps {
  invoices: BillingInvoiceDto[];
  pagination: PaginationMeta | null;
  search: string;
  busy: boolean;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onViewInvoice: (invoiceId: string) => void;
}

/** Searchable paginated invoice and payment-receipt ledger table for Super Admin. */
export function AdminInvoicesCard({
  invoices,
  pagination,
  search,
  busy,
  onSearchChange,
  onPageChange,
  onViewInvoice,
}: AdminInvoicesCardProps) {
  const columns: Array<DataTableColumn<BillingInvoiceDto>> = [
    {
      key: 'num',
      header: 'Invoice / Receipt',
      renderCell: (r) =>
        r.receiptNumber ? `${r.invoiceNumber} (${r.receiptNumber})` : r.invoiceNumber,
    },
    {
      key: 'owner',
      header: 'Owner',
      renderCell: (r) => `${r.ownerEmail}${r.shopName ? ` · ${r.shopName}` : ''}`,
    },
    { key: 'plan', header: 'Plan', renderCell: (r) => `${r.planName} (${r.billingCycle})` },
    { key: 'amt', header: 'Amount', renderCell: (r) => formatInrFromMinor(r.amountMinor) },
    { key: 'date', header: 'Issued', renderCell: (r) => formatDisplayTimestamp(r.issuedAt) },
    {
      key: 'status',
      header: 'Status',
      renderCell: (r) => (
        <StatusBadge tone={getInvoiceStatusTone(r.status)}>{r.status}</StatusBadge>
      ),
    },
    {
      key: 'view',
      header: 'Record',
      align: 'right',
      renderCell: (r) => (
        <RowActions
          items={[
            {
              label: 'View',
              variant: 'secondary',
              disabled: busy,
              onClick: () => onViewInvoice(r.id),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminTableCard
      caption="Billing invoices"
      columns={columns}
      rows={invoices}
      getRowKey={(r) => r.id}
      emptyTitle="No invoices found"
      emptyDescription="Issued invoices and paid receipts appear here."
      search={{
        label: 'Search invoices',
        placeholder: 'Search invoice number, receipt, shop, or email...',
        value: search,
        onChange: onSearchChange,
      }}
      pagination={pagination}
      onPageChange={onPageChange}
      busy={busy}
    />
  );
}
