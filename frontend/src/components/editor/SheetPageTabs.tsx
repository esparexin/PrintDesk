'use client';

export interface SheetPageTabsProps {
  pageCount: number;
  activePageIndex: number;
  onSelectPage: (pageIndex: number) => void;
}

/** Accessible tab strip switching between multi-page sheet composition canvases. */
export function SheetPageTabs({ pageCount, activePageIndex, onSelectPage }: SheetPageTabsProps) {
  if (pageCount <= 1) return null;
  return (
    <div role="tablist" aria-label="Sheet pages" className="flex flex-wrap justify-center gap-1.5">
      {Array.from({ length: pageCount }, (_, idx) => (
        <button
          key={idx}
          type="button"
          role="tab"
          aria-selected={idx === activePageIndex}
          onClick={() => onSelectPage(idx)}
          className={`min-h-10 cursor-pointer rounded-[var(--radius-sm)] border px-3 text-xs font-medium ${
            idx === activePageIndex
              ? 'border-[var(--color-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]'
              : 'border-[var(--color-border-subtle)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
          }`}
        >
          Page {idx + 1}
        </button>
      ))}
    </div>
  );
}
