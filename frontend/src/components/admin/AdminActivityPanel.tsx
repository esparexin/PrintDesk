import type { AdminActivityItemDto, PaginationMeta } from '@printdesk/contracts';
import { formatAdminTimestamp } from '../../lib/adminFormatting';
import type { DataTableColumn } from '../ui/DataTable';
import { AdminTableCard } from './AdminTableCard';

export interface AdminActivityPanelProps {
  items: readonly AdminActivityItemDto[];
  pagination: PaginationMeta | null;
  search: string;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
}

const COLUMNS: readonly DataTableColumn<AdminActivityItemDto>[] = [
  {
    key: 'time',
    header: 'Timestamp',
    renderCell: (row) => (
      <span className="whitespace-nowrap text-xs text-[var(--color-text-secondary)]">
        {formatAdminTimestamp(row.createdAt)}
      </span>
    ),
  },
  {
    key: 'actor',
    header: 'Actor',
    renderCell: (row) => (
      <span className="text-[var(--color-text-primary)]">{row.actorEmail ?? 'System'}</span>
    ),
  },
  {
    key: 'action',
    header: 'Action',
    renderCell: (row) => (
      <span className="font-mono text-xs text-[var(--color-text-primary)]">{row.action}</span>
    ),
  },
  {
    key: 'summary',
    header: 'Details',
    renderCell: (row) => (
      <span className="text-xs text-[var(--color-text-secondary)]">{row.summary}</span>
    ),
  },
];

/** Super Admin activity and subscription audit log viewer. */
export function AdminActivityPanel({
  items,
  pagination,
  search,
  onSearchChange,
  onPageChange,
}: AdminActivityPanelProps) {
  return (
    <AdminTableCard
      caption="Admin and subscription activity history"
      columns={COLUMNS}
      rows={items}
      getRowKey={(row) => row.id}
      emptyTitle="No admin activity recorded"
      emptyDescription="Plan, subscription, and shop governance actions appear here."
      search={{
        label: 'Search admin activity logs',
        placeholder: 'Filter by action, target, or email...',
        value: search,
        onChange: onSearchChange,
      }}
      pagination={pagination}
      onPageChange={onPageChange}
    />
  );
}
