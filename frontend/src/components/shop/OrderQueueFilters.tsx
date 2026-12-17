'use client';

import type { FormEvent } from 'react';
import {
  OPERATOR_STATUS_FILTERS,
  STREAM_STATUS_TEXT,
  type OrderStatusFilterValue,
  type SseConnectionState,
} from '../../lib/operatorOrderState';
import { Button } from '../ui/Button';
import { SearchInput } from '../ui/SearchInput';
import { StatusBadge } from '../ui/StatusBadge';
import { TabList } from '../ui/TabList';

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

/** Compact responsive queue toolbar combining search, status tabs, live SSE indicator, and refresh. */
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

  const sseTone =
    sseState === 'live'
      ? 'success'
      : sseState === 'offline' || sseState === 'disconnected'
        ? 'danger'
        : 'warning';
  const sseShort = sseState === 'live' ? 'Live' : sseState === 'offline' ? 'Offline' : 'Sync';

  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 lg:w-80 lg:shrink-0">
        <SearchInput
          label="Search by request ID or customer name"
          placeholder="Search customer or PD-1001"
          value={searchInput}
          onChange={onSearchInputChange}
          onClear={activeQuery || searchInput ? onClearSearch : undefined}
        />
        <Button type="submit" variant="secondary" size="sm" className="shrink-0">
          Search
        </Button>
      </form>

      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
        <TabList
          label="Filter print requests by status"
          variant="subtle"
          size="sm"
          scrollable
          items={OPERATOR_STATUS_FILTERS}
          value={activeStatus}
          onChange={onStatusChange}
          className="flex-1"
        />

        <div className="flex shrink-0 items-center gap-1.5">
          <StatusBadge tone={sseTone} dot className="hidden sm:inline-flex">
            <span title={STREAM_STATUS_TEXT[sseState]}>{sseShort}</span>
          </StatusBadge>
          <Button
            variant="secondary"
            size="sm"
            disabled={loading}
            aria-label={`${loading ? 'Syncing…' : 'Refresh'} requests (${STREAM_STATUS_TEXT[sseState]})`}
            onClick={onRefresh}
            className="shrink-0"
          >
            {loading ? 'Syncing…' : 'Refresh'}
          </Button>
        </div>
      </div>
    </div>
  );
}
