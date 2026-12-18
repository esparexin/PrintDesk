'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PaginationMeta } from '@printdesk/contracts';

export const DEFAULT_SEARCH_DEBOUNCE_MS = 250;

/** Returns a debounced copy of value, flushing immediately on the next tick when cleared to empty. */
export function useDebouncedValue<T>(value: T, delayMs = DEFAULT_SEARCH_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const delay = value === '' ? 0 : delayMs;
    const timer = globalThis.setTimeout(() => setDebounced(value), delay);
    return () => globalThis.clearTimeout(timer);
  }, [delayMs, value]);

  return debounced;
}

/** Coordinates a filter value that resets pagination to page 1 on change. */
export function useResettableFilter<T>(
  initial: T,
  setPage: (page: number) => void,
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(initial);
  const setFilter = useCallback(
    (next: T) => {
      setValue(next);
      setPage(1);
    },
    [setPage],
  );
  return [value, setFilter];
}

/** Coordinates paginated items, page reset on search change, and debounced query state. */
export function usePagedSearchList<T>() {
  const [items, setItems] = useState<T[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearchState] = useState('');
  const debouncedSearch = useDebouncedValue(search);

  const setSearch = useCallback((value: string) => {
    setSearchState(value);
    setPage(1);
  }, []);

  const applyPage = useCallback((res: { items: T[]; pagination: PaginationMeta }) => {
    setItems(res.items);
    setPagination(res.pagination);
  }, []);

  return {
    items,
    setItems,
    pagination,
    page,
    setPage,
    search,
    debouncedSearch,
    setSearch,
    applyPage,
  };
}
