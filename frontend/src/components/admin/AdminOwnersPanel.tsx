'use client';

import { useState } from 'react';
import {
  hasPlatformPermission,
  type AdminOwnerRowDto,
  type PlatformAccessDto,
  type PlatformStaffStatusFilter,
} from '@printdesk/contracts';
import { useAdminOwners } from '../../hooks/useAdminOwners';
import {
  PLATFORM_STATUS_FILTER_OPTIONS,
  buildPagedTableProps,
  formatOwnerShopsSummary,
} from '../../lib/adminUserFormatting';
import { formatDisplayTimestamp } from '../../lib/formatting';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { DataTableColumn } from '../ui/DataTable';
import { SelectField } from '../ui/SelectField';
import { AdminAccountCell, AdminSubscriptionCell, createActionsColumn } from './AdminAccountCell';
import { AdminDirectoryShell } from './AdminPanelState';

export interface AdminOwnersPanelProps {
  platformAccess: PlatformAccessDto | null;
  reloadKey?: number;
}

/** Dedicated /admin Shop Owners workspace separated from Platform RBAC Team and Roles. */
export function AdminOwnersPanel({ platformAccess, reloadKey = 0 }: AdminOwnersPanelProps) {
  const vm = useAdminOwners(true, reloadKey);
  const [confirmTarget, setConfirmTarget] = useState<AdminOwnerRowDto | null>(null);
  const canManageStatus = hasPlatformPermission(platformAccess, 'platform.owners.manage_status');

  const columns: readonly DataTableColumn<AdminOwnerRowDto>[] = [
    {
      key: 'owner',
      header: 'Shop Owner',
      renderCell: (row) => (
        <AdminAccountCell email={row.email} active={row.isActive} name={row.name} />
      ),
    },
    {
      key: 'shops',
      header: 'Shops & Staff',
      renderCell: (row) => (
        <span className="text-xs text-[var(--color-text-secondary)]">
          {formatOwnerShopsSummary(row.shops)}
        </span>
      ),
    },
    {
      key: 'subscription',
      header: 'Subscription & Joined',
      renderCell: (row) => (
        <AdminSubscriptionCell
          status={row.subscriptionStatus}
          detail={row.planName ?? 'No active plan'}
          timestampLabel={`Joined ${formatDisplayTimestamp(row.createdAt)}`}
        />
      ),
    },
    createActionsColumn((row) =>
      canManageStatus
        ? [
            {
              label: row.isActive ? 'Suspend' : 'Activate',
              variant: row.isActive ? 'danger' : 'secondary',
              disabled: vm.busy,
              onClick: () =>
                row.isActive
                  ? (vm.setError(null), setConfirmTarget(row))
                  : void vm.toggleOwnerStatus(row),
            },
          ]
        : [],
    ),
  ];

  return (
    <AdminDirectoryShell
      vm={vm}
      ready={vm.pagination !== null}
      loadingLabel="Loading shop owners..."
      table={{
        caption: 'Registered shop owners',
        columns,
        rows: vm.owners,
        getRowKey: (row) => row.ownerUserId,
        emptyTitle: 'No shop owners found',
        emptyDescription: 'Registered shop owner accounts appear here once businesses sign up.',
        hasActiveFilters: vm.statusFilter !== 'ALL',
        onClearFilters: () => vm.setStatusFilter('ALL'),
        header: (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="text-xs text-[var(--color-text-secondary)]">
              External shop owners and print shops. Tenant accounts never hold platform RBAC roles.
            </p>
            <SelectField
              id="admin-owners-status-filter"
              label="Owner status"
              value={vm.statusFilter}
              options={PLATFORM_STATUS_FILTER_OPTIONS}
              onChange={(e) => vm.setStatusFilter(e.target.value as PlatformStaffStatusFilter)}
              className="sm:w-48"
            />
          </div>
        ),
        ...buildPagedTableProps(vm, 'Search shop owners', 'Search owner email, name, or shop...'),
      }}
    >
      <ConfirmDialog
        open={confirmTarget !== null}
        title="Suspend shop owner?"
        description={`Suspending ${confirmTarget?.email ?? 'this owner'} blocks shop sessions until reactivated.`}
        confirmLabel="Suspend owner"
        busy={vm.busy}
        error={confirmTarget ? vm.error : null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() =>
          confirmTarget &&
          void vm.toggleOwnerStatus(confirmTarget).then((ok) => ok && setConfirmTarget(null))
        }
      />
    </AdminDirectoryShell>
  );
}
