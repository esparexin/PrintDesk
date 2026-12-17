import type { ReactNode } from 'react';
import type { PaginationMeta } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { DataTable, type DataTableProps } from '../ui/DataTable';
import { EmptyState } from '../ui/EmptyState';
import { PaginationBar } from '../ui/PaginationBar';
import { Panel } from '../ui/Panel';
import { SearchInput } from '../ui/SearchInput';

export interface AdminTableCardProps<T> extends Pick<
  DataTableProps<T>,
  'caption' | 'columns' | 'rows' | 'getRowKey' | 'selectedKey'
> {
  emptyTitle: string;
  emptyDescription: string;
  filteredEmptyTitle?: string | undefined;
  filteredEmptyDescription?: string | undefined;
  hasActiveFilters?: boolean | undefined;
  onClearFilters?: (() => void) | undefined;
  search?: {
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
  };
  pagination?: PaginationMeta | null;
  onPageChange?: (page: number) => void;
  busy?: boolean;
  header?: ReactNode;
}

/** Shared searchable, paginated table card reused across Super Admin management sections. */
export function AdminTableCard<T>({
  caption,
  columns,
  rows,
  getRowKey,
  selectedKey,
  emptyTitle,
  emptyDescription,
  filteredEmptyTitle = 'No matching results',
  filteredEmptyDescription = 'Adjust your search or filters to view matching records.',
  hasActiveFilters = false,
  onClearFilters,
  search,
  pagination,
  onPageChange,
  busy = false,
  header,
}: AdminTableCardProps<T>) {
  const isFiltered = Boolean(search?.value.trim() || hasActiveFilters);
  const handleClear = () => {
    if (search?.value) search.onChange('');
    onClearFilters?.();
  };

  return (
    <Panel padding="none">
      {header && <div className="border-b border-[var(--color-border-subtle)] p-4">{header}</div>}
      {search && (
        <div className="border-b border-[var(--color-border-subtle)] p-4">
          <search>
            <SearchInput
              label={search.label}
              placeholder={search.placeholder}
              value={search.value}
              onChange={search.onChange}
              onClear={() => search.onChange('')}
            />
          </search>
        </div>
      )}
      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title={isFiltered ? filteredEmptyTitle : emptyTitle}
            description={isFiltered ? filteredEmptyDescription : emptyDescription}
            action={
              isFiltered && (search?.value || onClearFilters) ? (
                <Button variant="secondary" onClick={handleClear}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <DataTable
          caption={caption}
          columns={columns}
          rows={rows}
          selectedKey={selectedKey}
          getRowKey={getRowKey}
        />
      )}
      {pagination && onPageChange && (
        <PaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          disabled={busy}
          onPageChange={onPageChange}
        />
      )}
    </Panel>
  );
}
