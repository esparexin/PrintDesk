'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PaginationMeta } from '@printdesk/contracts';

/** Returns a debounced copy of value, flushing immediately on the next tick when cleared to empty. */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const delay = value === '' ? 0 : delayMs;
    const timer = globalThis.setTimeout(() => setDebounced(value), delay);
    return () => globalThis.clearTimeout(timer);
  }, [delayMs, value]);

  return debounced;
}

/** Coordinates paginated items, page reset on search change, and debounced query state. */
export function usePagedSearchList<T>() {
  const [items, setItems] = useState<T[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearchState] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);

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
