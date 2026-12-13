'use client';

import type { OperatorOrderSummaryDto, PaginationMeta } from '@printdesk/contracts';
import type { OperatorQueueFilterState } from '../../lib/operatorOrderState';
import { ORDER_STATUS_INFO, formatRemainingCountdown } from '../../lib/orderFormatting';
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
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
  if (loading && items.length === 0) return <LoadingState message="Loading print requests…" />;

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
    const hasFilter = Boolean(filter.q || filter.status !== 'ALL');
    return (
      <Panel className="flex flex-col gap-3 text-sm text-[var(--color-text-secondary)]">
        <p className="font-medium text-[var(--color-text-primary)]">
          {hasFilter ? 'No matching print requests' : 'No print requests yet'}
        </p>
        <p>
          {hasFilter
            ? 'Adjust your search text or status filter to view other requests.'
            : 'Customer uploads from your shop QR link will appear here automatically.'}
        </p>
        {hasFilter && (
          <div>
            <Button variant="secondary" onClick={onResetFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </Panel>
    );
  }

  return (
    <Panel padding="none" className="flex flex-col gap-3">
      <OrderQueueDesktopTable
        items={items}
        selectedOrderId={selectedOrderId}
        nowMs={nowMs}
        onSelectOrder={onSelectOrder}
      />
      <ul className="divide-y divide-[var(--color-border-subtle)] md:hidden">
        {items.map((item) => {
          const selected = item.id === selectedOrderId;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelectOrder(item.id)}
                className={`flex min-h-11 w-full cursor-pointer flex-col gap-1 px-4 py-3 text-left transition-colors ${
                  selected
                    ? 'bg-[var(--color-accent-subtle)]'
                    : 'hover:bg-[var(--color-surface-subtle)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold tabular-nums text-[var(--color-text-primary)]">
                    {item.orderNumber} · {item.customerName}
                  </span>
                  <span className="text-xs font-medium text-[var(--color-accent)]">
                    {ORDER_STATUS_INFO[item.status].label}
                  </span>
                </div>
                <p className="text-xs text-[var(--color-text-secondary)] tabular-nums">
                  {item.filesCount} file(s) · {formatRemainingCountdown(item.expiresAt, nowMs)}
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] px-4 py-3 text-xs">
          <span className="tabular-nums text-[var(--color-text-secondary)]">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total})
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={loading || pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={loading || pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
