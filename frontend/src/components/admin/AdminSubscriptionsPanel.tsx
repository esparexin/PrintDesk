'use client';

import { useState } from 'react';
import type {
  AdminUpdateOwnerSubscriptionInput,
  OwnerSubscriptionDto,
  PaginationMeta,
  SubscriptionPlanDto,
} from '@printdesk/contracts';
import {
  formatAdminTimestamp,
  formatInrFromMinor,
  getSubscriptionTone,
} from '../../lib/adminFormatting';
import { Button } from '../ui/Button';
import type { DataTableColumn } from '../ui/DataTable';
import { StatusBadge } from '../ui/StatusBadge';
import { AdminSubscriptionEditor } from './AdminSubscriptionEditor';
import { AdminTableCard } from './AdminTableCard';

export interface AdminSubscriptionsPanelProps {
  subscriptions: readonly OwnerSubscriptionDto[];
  plans: readonly SubscriptionPlanDto[];
  pagination: PaginationMeta | null;
  search: string;
  busy: boolean;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onUpdateSubscription: (
    ownerUserId: string,
    input: AdminUpdateOwnerSubscriptionInput,
  ) => Promise<boolean>;
}

/** Owner subscriptions listing and configuration table for Super Admin overrides and plan assignment. */
export function AdminSubscriptionsPanel({
  subscriptions,
  plans,
  pagination,
  search,
  busy,
  onSearchChange,
  onPageChange,
  onUpdateSubscription,
}: AdminSubscriptionsPanelProps) {
  const [selected, setSelected] = useState<OwnerSubscriptionDto | null>(null);

  const columns: readonly DataTableColumn<OwnerSubscriptionDto>[] = [
    {
      key: 'owner',
      header: 'Owner & Plan',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-[var(--color-text-primary)]">{row.planName}</span>
          <span className="text-xs text-[var(--color-text-secondary)]">
            Owner: {row.ownerUserId} · {row.billingCycle}
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      renderCell: (row) => (
        <StatusBadge tone={getSubscriptionTone(row.status)}>{row.status}</StatusBadge>
      ),
    },
    {
      key: 'price',
      header: 'Snapshot Price',
      renderCell: (row) => (
        <span className="tabular-nums text-[var(--color-text-primary)]">
          {formatInrFromMinor(row.lockedPriceMinor)}
        </span>
      ),
    },
    {
      key: 'staff',
      header: 'Staff Limit',
      renderCell: (row) => (
        <span className="tabular-nums text-[var(--color-text-secondary)]">
          {row.maxStaffPerOwner} staff
        </span>
      ),
    },
    {
      key: 'ends',
      header: 'Current Ends',
      renderCell: (row) => (
        <span className="text-xs text-[var(--color-text-secondary)]">
          {formatAdminTimestamp(row.currentPeriodEnd ?? row.trialEndsAt)}
        </span>
      ),
    },
    {
      key: 'manage',
      header: 'Actions',
      align: 'right',
      renderCell: (row) => (
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => setSelected(row)}>
          Configure
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {selected && (
        <AdminSubscriptionEditor
          key={selected.ownerUserId}
          subscription={selected}
          publishedPlans={plans.filter((p) => p.status === 'PUBLISHED')}
          busy={busy}
          onSave={onUpdateSubscription}
          onClose={() => setSelected(null)}
        />
      )}
      <AdminTableCard
        caption="Owner subscriptions"
        columns={columns}
        rows={subscriptions}
        selectedKey={selected?.id ?? null}
        getRowKey={(row) => row.id}
        emptyTitle="No subscriptions found"
        emptyDescription="Owner subscriptions are initialized when shops register."
        search={{
          label: 'Search owner subscriptions',
          placeholder: 'Filter by plan name, status, or owner ID...',
          value: search,
          onChange: onSearchChange,
        }}
        pagination={pagination}
        onPageChange={onPageChange}
        busy={busy}
      />
    </div>
  );
}
