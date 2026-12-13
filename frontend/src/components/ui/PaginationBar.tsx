import { Button } from './Button';

export interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems?: number | undefined;
  disabled?: boolean | undefined;
  onPageChange: (nextPage: number) => void;
}

/**
 * Compact accessible pagination strip preventing narrow mobile viewport crowding.
 */
export function PaginationBar({
  page,
  totalPages,
  totalItems,
  disabled = false,
  onPageChange,
}: PaginationBarProps) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] px-4 py-2.5 text-xs"
    >
      <span className="tabular-nums text-[var(--color-text-secondary)]">
        Page {page} of {totalPages}
        {typeof totalItems === 'number' ? ` (${totalItems})` : ''}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
