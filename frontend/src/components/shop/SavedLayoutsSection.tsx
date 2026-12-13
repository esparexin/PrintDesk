'use client';

import type { SavedLayoutDetailDto } from '@printdesk/contracts';
import { useOrderSavedLayouts } from '../../hooks/useOrderSavedLayouts';
import { Button } from '../ui/Button';
import { StatusBanner } from '../ui/StatusBanner';

export interface SavedLayoutsSectionProps {
  shopId: string;
  orderId: string;
  hasCleanImages: boolean;
  expired: boolean;
  onEditLayout: (detail: SavedLayoutDetailDto) => void;
}

/** Displays order saved photo sheets with manual print-status toggle, reopen, and delete actions. */
export function SavedLayoutsSection({
  shopId,
  orderId,
  hasCleanImages,
  expired,
  onEditLayout,
}: SavedLayoutsSectionProps) {
  const { layouts, loading, mutatingId, error, loadLayoutDetail, togglePrintStatus, removeLayout } =
    useOrderSavedLayouts(shopId, orderId, hasCleanImages, expired);

  if (!hasCleanImages || expired || (!loading && layouts.length === 0 && !error)) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--color-border-subtle)] pt-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[var(--color-text-primary)]">
          Saved Photo Layouts ({layouts.length})
        </span>
        {loading && <span className="text-[var(--color-text-secondary)]">Loading…</span>}
      </div>
      {error && <StatusBanner tone="error" message={error} />}
      <ul className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)]">
        {layouts.map((layout) => {
          const isPrinted = layout.printStatus === 'PRINTED';
          const busy = mutatingId === layout.id;
          return (
            <li
              key={layout.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
            >
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">{layout.name}</p>
                <p className="text-[11px] text-[var(--color-text-secondary)]">
                  {layout.itemsCount} photo(s) · {layout.pageCount} page(s) ·{' '}
                  <strong className={isPrinted ? 'text-[var(--color-success)]' : ''}>
                    {isPrinted ? 'Printed' : 'Pending Print'}
                  </strong>
                </p>
              </div>
              <div className="flex gap-1.5">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void loadLayoutDetail(layout.id).then((d) => d && onEditLayout(d))}
                  className="min-h-9 px-2.5 text-xs"
                >
                  Open
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void togglePrintStatus(layout.id, isPrinted ? 'PENDING_PRINT' : 'PRINTED')
                  }
                  className="min-h-9 px-2.5 text-xs"
                >
                  {isPrinted ? 'Mark Pending' : 'Mark Printed'}
                </Button>
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() => void removeLayout(layout.id)}
                  className="min-h-9 px-2.5 text-xs"
                >
                  Delete
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
