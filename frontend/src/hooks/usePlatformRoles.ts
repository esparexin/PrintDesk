'use client';

import { useCallback, useState } from 'react';
import type {
  CreatePlatformRoleInput,
  PlatformRoleDto,
  UpdatePlatformRoleInput,
} from '@printdesk/contracts';
import {
  createPlatformRole,
  deletePlatformRole,
  listPlatformRoles,
  updatePlatformRole,
} from '../lib/api/platformRbac';
import { useAsyncMutation, useManagedLoad } from './useAsyncMutation';

/**
 * Coordinates the /admin Roles & Permissions catalog and custom role lifecycle mutations.
 */
export function usePlatformRoles(enabled: boolean, externalReloadKey = 0) {
  const [roles, setRoles] = useState<PlatformRoleDto[]>([]);
  const mutation = useAsyncMutation();

  const fetchRoles = useCallback(
    async (signal: AbortSignal) => {
      void externalReloadKey;
      const res = await listPlatformRoles({ signal });
      if (!signal.aborted) setRoles(res.items);
    },
    [externalReloadKey],
  );

  const { loading, loadError } = useManagedLoad(
    enabled,
    'Unable to load platform roles.',
    fetchRoles,
  );

  const createRole = (input: CreatePlatformRoleInput) =>
    mutation.runMutation(async () => {
      const created = await createPlatformRole(input);
      setRoles((prev) => [...prev, created]);
      mutation.setNotice(`Platform role "${created.name}" created.`);
    }, 'Unable to create platform role.');

  const saveRole = (roleId: string, input: UpdatePlatformRoleInput) =>
    mutation.runMutation(async () => {
      const updated = await updatePlatformRole(roleId, input);
      setRoles((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      mutation.setNotice(`Platform role "${updated.name}" updated.`);
    }, 'Unable to update platform role.');

  const removeRole = (role: PlatformRoleDto) =>
    mutation.runMutation(async () => {
      await deletePlatformRole(role.id);
      setRoles((prev) => prev.filter((item) => item.id !== role.id));
      mutation.setNotice(`Deleted custom role "${role.name}".`);
    }, 'Unable to delete platform role.');

  return {
    roles,
    loading,
    loadError,
    busy: mutation.busy,
    error: mutation.error,
    notice: mutation.notice,
    setError: mutation.setError,
    createRole,
    saveRole,
    removeRole,
  };
}
