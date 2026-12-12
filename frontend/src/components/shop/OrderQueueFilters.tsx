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
 * Search bar, status filter pills, and live connection indicator for operator request queue.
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

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-[var(--color-text-secondary)]">
          <span
            aria-hidden="true"
            className={`mr-1.5 inline-block h-2 w-2 rounded-full ${
              sseState === 'live'
                ? 'bg-[var(--color-success)]'
                : sseState === 'offline' || sseState === 'disconnected'
                  ? 'bg-[var(--color-danger)]'
                  : 'bg-[var(--color-warning)]'
            }`}
          />
          {STREAM_STATUS_TEXT[sseState]}
        </p>
        <Button variant="secondary" disabled={loading} onClick={onRefresh}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          aria-label="Search by request ID or customer name"
          placeholder="Search customer or PD-1001"
          value={searchInput}
          onChange={(e) => onSearchInputChange(e.target.value)}
          className="min-h-11 flex-1 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-base text-[var(--color-text-primary)] sm:text-sm"
        />
        <div className="flex gap-2">
          <Button type="submit" variant="secondary" className="flex-1 sm:flex-none">
            Search
          </Button>
          {activeQuery && (
            <Button type="button" variant="secondary" onClick={onClearSearch}>
              Clear
            </Button>
          )}
        </div>
      </form>

      <div
        role="tablist"
        aria-label="Filter print requests by status"
        className="flex flex-wrap gap-1.5"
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
              className={`min-h-11 cursor-pointer rounded-[var(--radius-md)] border px-3 py-1.5 text-xs font-medium transition-colors ${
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
    </div>
  );
}
