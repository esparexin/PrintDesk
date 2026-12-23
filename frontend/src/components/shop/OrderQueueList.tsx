'use client';

import {
  DEFAULT_OPERATOR_ORDER_QUEUE_FILTER,
  type OperatorOrderSummaryDto,
  type PaginationMeta,
} from '@printdesk/contracts';
import type { OperatorQueueFilterState } from '../../lib/operatorOrderState';
import {
  ORDER_STATUS_BADGE_TONE,
  ORDER_STATUS_INFO,
  formatRemainingCountdown,
} from '../../lib/orderFormatting';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { PaginationBar } from '../ui/PaginationBar';
import { Panel } from '../ui/Panel';
import { SkeletonList } from '../ui/Skeleton';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';
import { OrderQueueDesktopTable } from './OrderQueueDesktopTable';

export interface OrderQueueListProps {
  items: readonly OperatorOrderSummaryDto[];
  pagination: PaginationMeta;
  filter: OperatorQueueFilterState;
  selectedOrderId: string | null;
  loading: boolean;
  error: string | null;
  nowMs: number;
  onSelectOrder: (orderId: string) => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
  onResetFilters: () => void;
}

/** Responsive queue state wrapper with desktop table, mobile cards, and pagination. */
export function OrderQueueList({
  items,
  pagination,
  filter,
  selectedOrderId,
  loading,
  error,
  nowMs,
  onSelectOrder,
  onPageChange,
  onRetry,
  onResetFilters,
}: OrderQueueListProps) {
  if (loading && items.length === 0)
    return <SkeletonList label="Loading print requests…" rows={4} />;

  if (error && items.length === 0) {
    return (
      <Panel className="flex flex-col gap-3">
        <StatusBanner tone="error" message={error} />
        <div>
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </Panel>
    );
  }

  if (items.length === 0) {
    const hasFilter = Boolean(filter.q || filter.status !== DEFAULT_OPERATOR_ORDER_QUEUE_FILTER);
    const title = hasFilter
      ? filter.status === 'EXPIRED' && !filter.q
        ? 'No expired print requests'
        : 'No matching print requests'
      : 'No received print requests';
    const description = hasFilter
      ? 'Adjust your search text or status filter to view other requests.'
      : 'New customer uploads from your shop QR link will appear here automatically.';
    return (
      <EmptyState
        title={title}
        description={description}
        action={
          hasFilter ? (
            <Button variant="secondary" onClick={onResetFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <Panel
      padding="none"
      className={`flex flex-col transition-opacity ${loading ? 'opacity-75' : ''}`}
    >
      <OrderQueueDesktopTable
        items={items}
        selectedOrderId={selectedOrderId}
        nowMs={nowMs}
        onSelectOrder={onSelectOrder}
      />
      <ul className="divide-y divide-[var(--color-border-subtle)] md:hidden">
        {items.map((item) => {
          const selected = item.id === selectedOrderId;
          const expired = Date.parse(item.expiresAt) <= nowMs;
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectOrder(item.id)}
                className={`flex min-h-11 w-full cursor-pointer flex-col gap-1.5 px-4 py-3 text-left transition-colors ${
                  selected
                    ? 'bg-[var(--color-accent-subtle)]'
                    : 'hover:bg-[var(--color-surface-subtle)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-semibold tabular-nums text-[var(--color-text-primary)]">
                    {item.orderNumber} · {item.customerName}
                  </span>
                  <StatusBadge tone={ORDER_STATUS_BADGE_TONE[item.status]}>
                    {ORDER_STATUS_INFO[item.status].label}
                  </StatusBadge>
                </div>
                <p
                  className={`text-xs tabular-nums ${
                    expired
                      ? 'font-medium text-[var(--color-danger)]'
                      : 'text-[var(--color-text-secondary)]'
                  }`}
                >
                  {item.filesCount} file(s) · {formatRemainingCountdown(item.expiresAt, nowMs)}
                </p>
              </button>
            </li>
          );
        })}
      </ul>
      <PaginationBar
        page={pagination.page}
        totalPages={pagination.totalPages}
        totalItems={pagination.total}
        disabled={loading}
        onPageChange={onPageChange}
      />
    </Panel>
  );
}
