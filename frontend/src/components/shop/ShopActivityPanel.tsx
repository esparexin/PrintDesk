'use client';

import type { ShopActivityItemDto } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';

export interface ShopActivityPanelProps {
  items: ShopActivityItemDto[];
  nextCursor: string | null;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore: () => void;
}

/**
 * Displays owner-only chronological shop audit and order activity timeline.
 */
export function ShopActivityPanel({
  items,
  nextCursor,
  loading,
  loadingMore,
  error,
  onRefresh,
  onLoadMore,
}: ShopActivityPanelProps) {
  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Activity history
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Owner-visible audit trail across shop settings, team access, and order updates.
          </p>
        </div>
        <Button variant="secondary" disabled={loading} onClick={onRefresh}>
          Refresh
        </Button>
      </div>

      {error && <StatusBanner tone="error" message={error} />}

      {loading ? (
        <LoadingState message="Loading activity history..." />
      ) : items.length === 0 ? (
        <EmptyState bordered={false} description="No recorded activity yet." />
      ) : (
        <ul className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)]">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
            >
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">{item.summary}</p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {item.source === 'ORDER' ? 'Order event' : 'Shop audit'} ·{' '}
                  {item.actorEmail ?? 'System / Customer'}
                </p>
              </div>
              <time
                dateTime={item.createdAt}
                className="text-xs text-[var(--color-text-secondary)]"
              >
                {new Date(item.createdAt).toLocaleString()}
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
