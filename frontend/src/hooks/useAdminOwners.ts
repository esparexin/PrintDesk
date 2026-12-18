'use client';

import { useCallback } from 'react';
import type { AdminOwnerRowDto, PlatformStaffStatusFilter } from '@printdesk/contracts';
import { listAdminOwners, updateAdminOwnerStatus } from '../lib/api/platformRbac';
import { useAsyncMutation, useManagedLoad } from './useAsyncMutation';
import { usePagedSearchList, useResettableFilter } from './useDebouncedValue';

/**
 * Coordinates the /admin Shop Owners directory, search/status filtering, and owner suspension.
 */
export function useAdminOwners(enabled: boolean, externalReloadKey = 0) {
  const list = usePagedSearchList<AdminOwnerRowDto>();
  const { page, debouncedSearch, applyPage, setPage, setItems } = list;
  const [statusFilter, setStatusFilter] = useResettableFilter<PlatformStaffStatusFilter>(
    'ALL',
    setPage,
  );
  const mutation = useAsyncMutation();

  const fetchOwners = useCallback(
    async (signal: AbortSignal) => {
      void externalReloadKey;
      const res = await listAdminOwners(
        { page, limit: 15, search: debouncedSearch, status: statusFilter },
        { signal },
      );
      if (!signal.aborted) applyPage(res);
    },
    [page, debouncedSearch, statusFilter, applyPage, externalReloadKey],
  );

  const { loading, loadError } = useManagedLoad(
    enabled,
    'Unable to load shop owners.',
    fetchOwners,
  );

  const toggleOwnerStatus = (owner: AdminOwnerRowDto) =>
    mutation.runMutation(async () => {
      const updated = await updateAdminOwnerStatus(owner.ownerUserId, {
        isActive: !owner.isActive,
      });
      setItems((prev) =>
        prev.map((item) => (item.ownerUserId === updated.ownerUserId ? updated : item)),
      );
      mutation.setNotice(
        `Shop owner ${updated.email} ${updated.isActive ? 'reactivated' : 'suspended'}.`,
      );
    }, 'Unable to update shop owner status.');

  return {
    owners: list.items,
    pagination: list.pagination,
    search: list.search,
    setSearch: list.setSearch,
    setPage,
    statusFilter,
    setStatusFilter,
    loading,
    loadError,
    busy: mutation.busy,
    error: mutation.error,
    notice: mutation.notice,
    setError: mutation.setError,
    toggleOwnerStatus,
  };
}
