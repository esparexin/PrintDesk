import type { ReactNode } from 'react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | undefined;
  headerClassName?: string | undefined;
  cellClassName?: string | undefined;
  renderCell: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  caption: string;
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  getRowKey: (row: T) => string;
  selectedKey?: string | null | undefined;
  onRowClick?: ((row: T) => void) | undefined;
  density?: 'compact' | 'comfortable' | undefined;
  framed?: boolean | undefined;
  className?: string | undefined;
}

/**
 * Semantic responsive data table with consistent header styling, row dividers, and selection state.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowKey,
  selectedKey = null,
  onRowClick,
  density = 'compact',
  framed = false,
  className = '',
}: DataTableProps<T>) {
  const headPad = density === 'compact' ? 'py-2.5 px-2.5 first:pl-3.5 last:pr-3.5' : 'px-4 py-3';
  const cellPad = density === 'compact' ? 'py-2.5 px-2.5 first:pl-3.5 last:pr-3.5' : 'px-4 py-3';
  const frameClass = framed
    ? 'rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)]'
    : '';

  return (
    <div className={`overflow-x-auto ${frameClass} ${className}`}>
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-xs uppercase tracking-wide text-[var(--color-text-secondary)]">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`whitespace-nowrap font-semibold ${headPad} ${
                  col.align === 'right' ? 'text-right' : 'text-left'
                } ${col.headerClassName ?? ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border-subtle)] text-[length:var(--text-compact)]">
          {rows.map((row) => {
            const key = getRowKey(row);
            const selected = selectedKey === key;
            const clickable = Boolean(onRowClick);
            return (
              <tr
                key={key}
                tabIndex={clickable ? 0 : undefined}
                aria-selected={clickable ? selected : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                className={`transition-colors ${
                  selected
                    ? 'bg-[var(--color-accent-subtle)]'
                    : clickable
                      ? 'cursor-pointer hover:bg-[var(--color-surface-subtle)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]'
                      : ''
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`${cellPad} ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    } ${col.cellClassName ?? ''}`}
                  >
                    {col.renderCell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
