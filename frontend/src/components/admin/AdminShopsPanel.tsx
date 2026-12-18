'use client';

import type { AdminShopRowDto, PaginationMeta } from '@printdesk/contracts';
import { formatDisplayTimestamp } from '../../lib/formatting';
import type { DataTableColumn } from '../ui/DataTable';
import { StatusBadge } from '../ui/StatusBadge';
import { AdminSubscriptionCell, createActionsColumn } from './AdminAccountCell';
import { AdminTableCard } from './AdminTableCard';

export interface AdminShopsPanelProps {
  shops: readonly AdminShopRowDto[];
  pagination: PaginationMeta | null;
  search: string;
  busy: boolean;
  canManageStatus: boolean;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onToggleShop: (shop: AdminShopRowDto) => Promise<boolean>;
}

/** Platform Admin registered shops directory with storefront enable/disable controls. */
export function AdminShopsPanel({
  shops,
  pagination,
  search,
  busy,
  canManageStatus,
  onSearchChange,
  onPageChange,
  onToggleShop,
}: AdminShopsPanelProps) {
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
      header: 'Shop Owner',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="text-[var(--color-text-primary)]">{row.ownerEmail}</span>
            <StatusBadge tone={row.ownerActive ? 'neutral' : 'danger'}>
              {row.ownerActive ? 'Active' : 'Suspended'}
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
        <AdminSubscriptionCell
          status={row.subscriptionStatus}
          detail={`${row.staffCount}/${row.maxStaffPerOwner} staff`}
          timestampLabel={`Ends: ${formatDisplayTimestamp(row.currentPeriodEnd ?? row.trialEndsAt)}`}
        />
      ),
    },
    createActionsColumn((row) =>
      canManageStatus
        ? [
            {
              label: row.isActive ? 'Disable shop' : 'Enable shop',
              variant: row.isActive ? 'danger' : 'secondary',
              disabled: busy || row.archivedAt !== null,
              onClick: () => void onToggleShop(row),
            },
          ]
        : [],
    ),
  ];

  return (
    <AdminTableCard
      caption="Registered print shops"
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
  );
}
