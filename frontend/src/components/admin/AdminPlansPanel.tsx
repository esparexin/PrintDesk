'use client';

import { useState } from 'react';
import type {
  CreateSubscriptionPlanInput,
  SubscriptionPlanDto,
  UpdateSubscriptionPlanInput,
} from '@printdesk/contracts';
import { buildPlanActionItems, getPlanTone } from '../../lib/adminFormatting';
import { formatInrFromMinor } from '../../lib/formatting';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { DataTableColumn } from '../ui/DataTable';
import { RowActions } from '../ui/RowActions';
import { StatusBadge } from '../ui/StatusBadge';
import { AdminPlanForm } from './AdminPlanForm';
import { AdminTableCard } from './AdminTableCard';

export interface AdminPlansPanelProps {
  plans: readonly SubscriptionPlanDto[];
  busy: boolean;
  error?: string | null | undefined;
  onClearError?: (() => void) | undefined;
  onCreatePlan: (input: CreateSubscriptionPlanInput) => Promise<boolean>;
  onUpdatePlan: (planId: string, input: UpdateSubscriptionPlanInput) => Promise<boolean>;
  onPublishPlan: (planId: string) => Promise<boolean>;
  onArchivePlan: (planId: string) => Promise<boolean>;
}

/** Super Admin dynamic subscription plan lifecycle management panel. */
export function AdminPlansPanel(props: AdminPlansPanelProps) {
  const { plans, busy, error, onClearError } = props;
  const [formTarget, setFormTarget] = useState<'closed' | 'new' | SubscriptionPlanDto>('closed');
  const [archiveTarget, setArchiveTarget] = useState<SubscriptionPlanDto | null>(null);

  const columns: readonly DataTableColumn<SubscriptionPlanDto>[] = [
    {
      key: 'plan',
      header: 'Plan',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-[var(--color-text-primary)]">{row.name}</span>
          <span className="text-xs text-[var(--color-text-secondary)]">
            {row.code}
            {row.description ? ` · ${row.description}` : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      renderCell: (row) => <StatusBadge tone={getPlanTone(row.status)}>{row.status}</StatusBadge>,
    },
    {
      key: 'pricing',
      header: 'Pricing & Limits',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5 tabular-nums">
          <span className="text-[var(--color-text-primary)]">
            {formatInrFromMinor(row.monthlyPriceMinor)}/mo ·{' '}
            {formatInrFromMinor(row.yearlyPriceMinor)}/yr
          </span>
          <span className="text-xs text-[var(--color-text-secondary)]">
            {row.maxStaffPerOwner} staff · {row.maxShopsPerOwner} shop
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
          items={buildPlanActionItems({
            id: row.id,
            status: row.status,
            busy,
            onEdit: () => setFormTarget(row),
            onPublish: props.onPublishPlan,
            onArchive: () => (onClearError?.(), setArchiveTarget(row)),
          })}
        />
      ),
    },
  ];

  const cardHeader = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
          Subscription plans
        </h2>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Edits apply to future renewals; active owner snapshots stay locked until renewal.
        </p>
      </div>
      <Button variant="primary" size="sm" disabled={busy} onClick={() => setFormTarget('new')}>
        New plan
      </Button>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {formTarget !== 'closed' && (
        <AdminPlanForm
          key={formTarget === 'new' ? 'new' : formTarget.id}
          initialPlan={formTarget === 'new' ? null : formTarget}
          busy={busy}
          onCreate={props.onCreatePlan}
          onUpdate={props.onUpdatePlan}
          onCancel={() => setFormTarget('closed')}
        />
      )}
      <AdminTableCard
        caption="Subscription plans"
        columns={columns}
        rows={plans}
        getRowKey={(row) => row.id}
        emptyTitle="No subscription plans yet"
        emptyDescription="Create and publish a plan when ready."
        header={cardHeader}
      />
      <ConfirmDialog
        open={archiveTarget !== null}
        title="Archive subscription plan?"
        description={`Archived plan "${archiveTarget?.name ?? ''}" cannot be edited or assigned.`}
        confirmLabel="Archive plan"
        busy={busy}
        error={archiveTarget ? error : null}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) {
            void props.onArchivePlan(archiveTarget.id).then((ok) => ok && setArchiveTarget(null));
          }
        }}
      />
    </div>
  );
}
