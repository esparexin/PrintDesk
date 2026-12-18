'use client';

import { useCallback, useState } from 'react';
import type {
  OnboardPlatformStaffInput,
  PlatformRoleDto,
  PlatformStaffDto,
  PlatformStaffStatusFilter,
} from '@printdesk/contracts';
import {
  listPlatformRoles,
  listPlatformStaff,
  onboardPlatformStaff,
  removePlatformStaff,
  updatePlatformStaffRole,
  updatePlatformStaffStatus,
} from '../lib/api/platformRbac';
import { useAsyncMutation, useManagedLoad } from './useAsyncMutation';
import { usePagedSearchList, useResettableFilter } from './useDebouncedValue';

/**
 * Coordinates the /admin Platform Team directory, role filters, onboarding, and access updates.
 */
export function usePlatformStaff(enabled: boolean, externalReloadKey = 0) {
  const list = usePagedSearchList<PlatformStaffDto>();
  const { page, debouncedSearch, applyPage, setPage, setItems } = list;
  const [roles, setRoles] = useState<PlatformRoleDto[]>([]);
  const [statusFilter, setStatusFilter] = useResettableFilter<PlatformStaffStatusFilter>(
    'ALL',
    setPage,
  );
  const [roleFilter, setRoleFilter] = useResettableFilter<string>('ALL', setPage);
  const [localReload, setLocalReload] = useState(0);
  const mutation = useAsyncMutation();

  const fetchStaffAndRoles = useCallback(
    async (signal: AbortSignal) => {
      void externalReloadKey;
      void localReload;
      const [staffRes, rolesRes] = await Promise.all([
        listPlatformStaff(
          {
            page,
            limit: 15,
            search: debouncedSearch,
            status: statusFilter,
            roleId: roleFilter === 'ALL' ? undefined : roleFilter,
          },
          { signal },
        ),
        listPlatformRoles({ signal }),
      ]);
      if (!signal.aborted) {
        applyPage(staffRes);
        setRoles(rolesRes.items);
      }
    },
    [page, debouncedSearch, statusFilter, roleFilter, applyPage, externalReloadKey, localReload],
  );

  const { loading, loadError } = useManagedLoad(
    enabled,
    'Unable to load platform staff.',
    fetchStaffAndRoles,
  );

  const onboardStaff = (input: OnboardPlatformStaffInput) =>
    mutation.runMutation(async () => {
      const created = await onboardPlatformStaff(input);
      setLocalReload((n) => n + 1);
      mutation.setNotice(`Platform access granted to ${created.email} (${created.roleName}).`);
    }, 'Unable to onboard platform staff member.');

  const toggleStaffStatus = (staff: PlatformStaffDto) =>
    mutation.runMutation(async () => {
      const updated = await updatePlatformStaffStatus(staff.id, {
        accessActive: !staff.accessActive,
      });
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      mutation.setNotice(
        `Platform access for ${updated.email} ${updated.accessActive ? 'activated' : 'suspended'}.`,
      );
    }, 'Unable to update platform staff status.');

  const changeStaffRole = (staff: PlatformStaffDto, roleId: string) =>
    mutation.runMutation(async () => {
      const updated = await updatePlatformStaffRole(staff.id, { roleId });
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      mutation.setNotice(`Updated ${updated.email} role to ${updated.roleName}.`);
    }, 'Unable to update platform role.');

  const removeStaff = (staff: PlatformStaffDto) =>
    mutation.runMutation(async () => {
      await removePlatformStaff(staff.id);
      setLocalReload((n) => n + 1);
      mutation.setNotice(`Removed platform access for ${staff.email}.`);
    }, 'Unable to remove platform staff member.');

  return {
    staff: list.items,
    roles,
    pagination: list.pagination,
    search: list.search,
    setSearch: list.setSearch,
    setPage,
    statusFilter,
    setStatusFilter,
    roleFilter,
    setRoleFilter,
    loading,
    loadError,
    busy: mutation.busy,
    error: mutation.error,
    notice: mutation.notice,
    setError: mutation.setError,
    onboardStaff,
    toggleStaffStatus,
    changeStaffRole,
    removeStaff,
  };
}
