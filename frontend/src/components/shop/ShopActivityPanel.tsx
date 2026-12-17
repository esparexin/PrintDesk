'use client';

import type { ShopActivityItemDto } from '@printdesk/contracts';
import { formatDisplayTimestamp } from '../../lib/formatting';
import {
  DEFAULT_ACTIVITY_FILTERS,
  getActivityMetaLine,
  hasActiveActivityFilters,
  type ShopActivityFilters,
} from '../../lib/shopActivityState';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Panel } from '../ui/Panel';
import { SkeletonList } from '../ui/Skeleton';
import { StatusBanner } from '../ui/StatusBanner';
import { ShopActivityFilterBar } from './ShopActivityFilterBar';

export interface ShopActivityPanelProps {
  items: ShopActivityItemDto[];
  nextCursor: string | null;
  filters?: ShopActivityFilters;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore: () => void;
  onApplyFilters?: (next: ShopActivityFilters) => void;
  onResetFilters?: () => void;
}

/** Owner-only searchable, filterable, paginated timeline across shop and order activity. */
export function ShopActivityPanel({
  items,
  nextCursor,
  filters = DEFAULT_ACTIVITY_FILTERS,
  loading,
  loadingMore,
  error,
  onRefresh,
  onLoadMore,
  onApplyFilters,
  onResetFilters,
}: ShopActivityPanelProps) {
  const filtered = hasActiveActivityFilters(filters);

  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Activity history
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Owner-visible audit trail across print requests, downloads, staff access, and settings.
          </p>
        </div>
        <Button variant="secondary" disabled={loading} onClick={onRefresh}>
          Refresh
        </Button>
      </div>

      <ShopActivityFilterBar
        key={JSON.stringify(filters)}
        filters={filters}
        loading={loading}
        onApply={onApplyFilters}
        onReset={onResetFilters}
      />

      {error && <StatusBanner tone="error" message={error} />}

      {loading && items.length === 0 ? (
        <SkeletonList label="Loading activity history..." rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          bordered={false}
          description={
            filtered ? 'No activity matches the selected filters.' : 'No recorded activity yet.'
          }
          action={
            filtered && onResetFilters ? (
              <Button variant="secondary" onClick={onResetFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul
          className={`divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] transition-opacity ${loading ? 'opacity-75' : ''}`}
        >
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
            >
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">{item.summary}</p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {getActivityMetaLine(item)}
                </p>
              </div>
              <time
                dateTime={item.createdAt}
                className="text-xs text-[var(--color-text-secondary)]"
              >
                {formatDisplayTimestamp(item.createdAt)}
              </time>
            </li>
          ))}
        </ul>
      )}

      {nextCursor && (
        <div className="flex justify-center">
          <Button variant="secondary" disabled={loadingMore} onClick={onLoadMore}>
            {loadingMore ? 'Loading...' : 'Load older activity'}
          </Button>
        </div>
      )}
    </Panel>
  );
}
