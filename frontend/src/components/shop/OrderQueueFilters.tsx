'use client';

import type { FormEvent } from 'react';
import {
  OPERATOR_STATUS_FILTERS,
  STREAM_STATUS_TEXT,
  type OrderStatusFilterValue,
  type SseConnectionState,
} from '../../lib/operatorOrderState';
import { Button } from '../ui/Button';

export interface OrderQueueFiltersProps {
  searchInput: string;
  activeQuery: string;
  activeStatus: OrderStatusFilterValue;
  sseState: SseConnectionState;
  loading: boolean;
  onSearchInputChange: (value: string) => void;
  onSearchSubmit: () => void;
  onClearSearch: () => void;
  onStatusChange: (status: OrderStatusFilterValue) => void;
  onRefresh: () => void;
}

/**
 * Compact mobile-first search row, scrollable status filters, and subtle secondary sync controls.
 */
export function OrderQueueFilters({
  searchInput,
  activeQuery,
  activeStatus,
  sseState,
  loading,
  onSearchInputChange,
  onSearchSubmit,
  onClearSearch,
  onStatusChange,
  onRefresh,
}: OrderQueueFiltersProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearchSubmit();
  }

  const dotTone =
    sseState === 'live'
      ? 'bg-[var(--color-success)]'
      : sseState === 'offline' || sseState === 'disconnected'
        ? 'bg-[var(--color-danger)]'
        : 'bg-[var(--color-warning)]';

  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="search"
          aria-label="Search by request ID or customer name"
          placeholder="Search customer or PD-1001"
          value={searchInput}
          onChange={(e) => onSearchInputChange(e.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-base text-[var(--color-text-primary)] sm:text-sm"
        />
        <Button type="submit" variant="secondary" className="shrink-0 px-3">
          Search
        </Button>
        {activeQuery && (
          <Button
            type="button"
            variant="secondary"
            onClick={onClearSearch}
            className="shrink-0 px-3"
          >
            Clear
          </Button>
        )}
      </form>

      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filter print requests by status"
          className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto sm:flex-wrap"
        >
          {OPERATOR_STATUS_FILTERS.map((opt) => {
            const active = activeStatus === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStatusChange(opt.value)}
                className={`min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-[var(--radius-md)] border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            title={STREAM_STATUS_TEXT[sseState]}
            className="hidden items-center gap-1.5 text-xs text-[var(--color-text-secondary)] sm:inline-flex"
          >
            <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${dotTone}`} />
            {STREAM_STATUS_TEXT[sseState]}
          </span>
          <button
            type="button"
            disabled={loading}
            aria-label={`Refresh requests (${STREAM_STATUS_TEXT[sseState]})`}
            onClick={onRefresh}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-md)] px-2 text-xs font-medium text-[var(--color-text-secondary)] underline-offset-2 hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)] hover:underline disabled:opacity-50"
          >
            <span
              aria-hidden="true"
              className={`inline-block h-2 w-2 rounded-full sm:hidden ${dotTone}`}
            />
            {loading ? 'Syncing…' : 'Refresh'}
          </button>
        </div>
      </div>
    </div>
  );
}
