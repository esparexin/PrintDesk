'use client';

import { useState } from 'react';
import type { AdminShopRowDto, PaginationMeta } from '@printdesk/contracts';
import { formatDisplayTimestamp, getSubscriptionTone } from '../../lib/formatting';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { DataTableColumn } from '../ui/DataTable';
import { RowActions } from '../ui/RowActions';
import { StatusBadge } from '../ui/StatusBadge';
import { AdminTableCard } from './AdminTableCard';

export interface AdminShopsPanelProps {
  shops: readonly AdminShopRowDto[];
  pagination: PaginationMeta | null;
  search: string;
  busy: boolean;
  error?: string | null | undefined;
  onClearError?: (() => void) | undefined;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onToggleShop: (shop: AdminShopRowDto) => Promise<boolean>;
  onToggleOwner: (shop: AdminShopRowDto) => Promise<boolean>;
}

/** Super Admin registered shops and owner account management table with search and status controls. */
export function AdminShopsPanel(props: AdminShopsPanelProps) {
  const { shops, pagination, search, busy, error, onClearError } = props;
  const { onSearchChange, onPageChange, onToggleShop, onToggleOwner } = props;
  const [confirmTarget, setConfirmTarget] = useState<AdminShopRowDto | null>(null);

  const columns: readonly DataTableColumn<AdminShopRowDto>[] = [
    {
      key: 'shop',
      header: 'Shop',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[var(--color-text-primary)]">{row.shopName}</span>
            <StatusBadge tone={row.archivedAt ? 'warning' : row.isActive ? 'success' : 'danger'}>
              {row.archivedAt ? 'Archived' : row.isActive ? 'Active' : 'Disabled'}
            </StatusBadge>
          </div>
          <span className="text-xs text-[var(--color-text-secondary)]">/s/{row.shopSlug}</span>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="text-[var(--color-text-primary)]">{row.ownerEmail}</span>
            <StatusBadge tone={row.ownerActive ? 'neutral' : 'danger'}>
              {row.ownerActive ? 'Enabled' : 'Suspended'}
            </StatusBadge>
          </div>
          {row.ownerName && (
            <span className="text-xs text-[var(--color-text-secondary)]">{row.ownerName}</span>
          )}
        </div>
      ),
    },
    {
      key: 'subscription',
      header: 'Subscription & Staff',
      renderCell: (row) => (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <StatusBadge tone={getSubscriptionTone(row.subscriptionStatus)}>
              {row.subscriptionStatus}
            </StatusBadge>
            <span className="text-xs tabular-nums text-[var(--color-text-secondary)]">
              {row.staffCount}/{row.maxStaffPerOwner} staff
            </span>
          </div>
          <span className="text-xs text-[var(--color-text-secondary)]">
            Ends: {formatDisplayTimestamp(row.currentPeriodEnd ?? row.trialEndsAt)}
          </span>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      renderCell: (row) => (
        <RowActions
          items={[
            {
              label: row.isActive ? 'Disable shop' : 'Enable shop',
              variant: 'secondary',
              disabled: busy || row.archivedAt !== null,
              onClick: () => void onToggleShop(row),
            },
            {
              label: row.ownerActive ? 'Suspend owner' : 'Activate owner',
              variant: row.ownerActive ? 'danger' : 'secondary',
              disabled: busy,
              onClick: () =>
                row.ownerActive
                  ? (onClearError?.(), setConfirmTarget(row))
                  : void onToggleOwner(row),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <AdminTableCard
        caption="Registered shops, owners, and subscriptions"
        columns={columns}
        rows={shops}
        getRowKey={(row) => row.shopId}
        emptyTitle="No shops match this search"
        emptyDescription="Adjust your search filter or wait for print shops to register."
        search={{
          label: 'Search shops or owner email',
          placeholder: 'Search by shop name, slug, or owner email...',
          value: search,
          onChange: onSearchChange,
        }}
        pagination={pagination}
        onPageChange={onPageChange}
        busy={busy}
      />
      <ConfirmDialog
        open={confirmTarget !== null}
        title="Suspend shop owner account?"
        description={`Suspending ${confirmTarget?.ownerEmail ?? 'this owner'} revokes active sessions until re-enabled.`}
        confirmLabel="Suspend owner"
        busy={busy}
        error={confirmTarget ? error : null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => {
          if (confirmTarget) {
            void onToggleOwner(confirmTarget).then((ok) => ok && setConfirmTarget(null));
          }
        }}
      />
    </>
  );
}
