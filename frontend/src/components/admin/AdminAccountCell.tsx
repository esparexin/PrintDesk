import { getSubscriptionTone } from '../../lib/formatting';
import type { DataTableColumn } from '../ui/DataTable';
import { RowActions, type RowActionItem } from '../ui/RowActions';
import { StatusBadge } from '../ui/StatusBadge';

export interface AdminAccountCellProps {
  email: string;
  active: boolean;
  name?: string | null | undefined;
}

/** Shared account identity cell showing email, active/suspended badge, and optional display name. */
export function AdminAccountCell({ email, active, name }: AdminAccountCellProps) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-2">
        <span className="font-medium text-[var(--color-text-primary)]">{email}</span>
        <StatusBadge tone={active ? 'success' : 'danger'}>
          {active ? 'Active' : 'Suspended'}
        </StatusBadge>
      </div>
      {name && <span className="text-xs text-[var(--color-text-secondary)]">{name}</span>}
    </div>
  );
}

export interface AdminSubscriptionCellProps {
  status: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | null;
  detail: string;
  timestampLabel: string;
}

/** Shared subscription badge + secondary detail + timestamp cell across /admin tables. */
export function AdminSubscriptionCell({
  status,
  detail,
  timestampLabel,
}: AdminSubscriptionCellProps) {
  return (
    <div className="flex flex-col gap-0.5 text-xs text-[var(--color-text-secondary)]">
      <div className="flex items-center gap-2">
        <StatusBadge tone={getSubscriptionTone(status ?? 'EXPIRED')}>
          {status ?? 'NONE'}
        </StatusBadge>
        <span>{detail}</span>
      </div>
      <span>{timestampLabel}</span>
    </div>
  );
}

/** Renders action buttons when permitted or a subtle read-only indicator otherwise. */
export function AdminRowActionsCell({ items }: { items: readonly RowActionItem[] }) {
  return items.length > 0 ? (
    <RowActions items={items} />
  ) : (
    <span className="text-xs text-[var(--color-text-secondary)]">Read-only</span>
  );
}

/** Shared right-aligned Actions column factory for /admin management tables. */
export function createActionsColumn<T>(
  getItems: (row: T) => readonly RowActionItem[],
): DataTableColumn<T> {
  return {
    key: 'actions',
    header: 'Actions',
    align: 'right',
    renderCell: (row) => <AdminRowActionsCell items={getItems(row)} />,
  };
}
