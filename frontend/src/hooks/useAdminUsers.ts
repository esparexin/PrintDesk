'use client';

import { useCallback, useState } from 'react';
import type {
  AdminRole,
  AdminUserRoleFilter,
  AdminUserRowDto,
  AdminUserStatusFilter,
} from '@printdesk/contracts';
import { getAdminRoleLabel } from '../lib/adminUserFormatting';
import { listAdminUsers, updateAdminUserRole, updateAdminUserStatus } from '../lib/api/admin';
import { useAbortableLoad, useAsyncMutation } from './useAsyncMutation';
import { usePagedSearchList } from './useDebouncedValue';

/**
 * Coordinates the /admin RBAC Users directory, filters, suspension, and admin role assignment.
 */
export function useAdminUsers(enabled: boolean, externalReloadKey = 0) {
  const list = usePagedSearchList<AdminUserRowDto>();
  const [statusFilter, setStatusState] = useState<AdminUserStatusFilter>('ALL');
  const [roleFilter, setRoleState] = useState<AdminUserRoleFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const mutation = useAsyncMutation();

  const { page, debouncedSearch, applyPage, setPage, setItems } = list;

  const setStatusFilter = useCallback(
    (next: AdminUserStatusFilter) => {
      setStatusState(next);
      setPage(1);
    },
    [setPage],
  );

  const setRoleFilter = useCallback(
    (next: AdminUserRoleFilter) => {
      setRoleState(next);
      setPage(1);
    },
    [setPage],
  );

  const onDone = useCallback(() => setLoading(false), []);

  const load = useCallback(
    async (signal: AbortSignal) => {
      void externalReloadKey;
      setLoading(true);
      setLoadError(null);
      const res = await listAdminUsers(
        {
          page,
          limit: 15,
          search: debouncedSearch,
          status: statusFilter,
          role: roleFilter,
        },
        { signal },
      );
      if (!signal.aborted) applyPage(res);
    },
    [page, debouncedSearch, statusFilter, roleFilter, applyPage, externalReloadKey],
  );

  useAbortableLoad({
    enabled,
    fallbackError: 'Unable to load platform users.',
    onError: setLoadError,
    onDone,
    load,
  });

  const toggleUserStatus = (user: AdminUserRowDto) =>
    mutation.runMutation(async () => {
      const updated = await updateAdminUserStatus(user.id, { isActive: !user.isActive });
      setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      mutation.setNotice(
        `User ${updated.email} ${updated.isActive ? 'reactivated' : 'suspended'}.`,
      );
    }, 'Unable to update user status.');

  const setUserAdminRole = (user: AdminUserRowDto, adminRole: AdminRole | null) =>
    mutation.runMutation(async () => {
      const updated = await updateAdminUserRole(user.id, { adminRole });
      setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      mutation.setNotice(
        adminRole
          ? `Assigned ${getAdminRoleLabel(adminRole)} role to ${updated.email}.`
          : `Revoked platform admin role for ${updated.email}.`,
      );
    }, 'Unable to update admin role.');

  return {
    users: list.items,
    pagination: list.pagination,
    search: list.search,
    setSearch: list.setSearch,
    setPage,
    statusFilter,
    setStatusFilter,
    roleFilter,
    setRoleFilter,
    resetFilters: () => {
      list.setSearch('');
      setStatusState('ALL');
      setRoleState('ALL');
      setPage(1);
    },
    loading,
    hasData: list.pagination !== null,
    busy: mutation.busy,
    error: mutation.error ?? loadError,
    notice: mutation.notice,
    clearError: () => mutation.setError(null),
    toggleUserStatus,
    setUserAdminRole,
  };
}
