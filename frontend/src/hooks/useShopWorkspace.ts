'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  AddShopMemberInput,
  CreateShopInput,
  ShopDetailDto,
  UpdateShopInput,
} from '@printdesk/contracts';
import {
  addShopMember,
  createShop,
  getShopDetail,
  removeShopMember,
  updateShop,
} from '../lib/api/shops';
import { toUiErrorMessage } from '../lib/apiClient';

/**
 * Coordinates shop registration, settings updates, and operator team management.
 */
export function useShopWorkspace(
  activeShopId: string | null,
  onWorkspaceMutated: () => Promise<void>,
) {
  const [shopDetail, setShopDetail] = useState<ShopDetailDto | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!activeShopId) {
      return;
    }
    let cancelled = false;
    void (async () => {
      setLoadingDetail(true);
      setError(null);
      try {
        const detail = await getShopDetail(activeShopId);
        if (!cancelled) setShopDetail(detail);
      } catch (err) {
        if (!cancelled) setError(toUiErrorMessage(err, 'Unable to load shop workspace.'));
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeShopId]);

  const runMutation = useCallback(async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError(toUiErrorMessage(err, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const registerShop = useCallback(
    (input: CreateShopInput) =>
      runMutation(async () => {
        const created = await createShop(input);
        setShopDetail(created);
        await onWorkspaceMutated();
        setNotice(`Registered shop "${created.name}".`);
      }, 'Unable to create shop.'),
    [onWorkspaceMutated, runMutation],
  );

  const saveShopSettings = useCallback(
    async (input: UpdateShopInput) => {
      if (!activeShopId) return;
      await runMutation(async () => {
        const updated = await updateShop(activeShopId, input);
        setShopDetail(updated);
        await onWorkspaceMutated();
        setNotice('Shop settings updated.');
      }, 'Unable to update shop settings.');
    },
    [activeShopId, onWorkspaceMutated, runMutation],
  );

  const inviteMember = useCallback(
    (input: AddShopMemberInput) => {
      if (!activeShopId) return Promise.resolve(false);
      return runMutation(async () => {
        const members = await addShopMember(activeShopId, input);
        setShopDetail((prev) => (prev ? { ...prev, members } : prev));
        setNotice(`Saved access for ${input.email}.`);
      }, 'Unable to add shop member.');
    },
    [activeShopId, runMutation],
  );

  const removeMember = useCallback(
    async (memberId: string) => {
      if (!activeShopId) return;
      await runMutation(async () => {
        const members = await removeShopMember(activeShopId, memberId);
        setShopDetail((prev) => (prev ? { ...prev, members } : prev));
        setNotice('Member access removed.');
      }, 'Unable to remove member.');
    },
    [activeShopId, runMutation],
  );

  return {
    shopDetail: activeShopId ? shopDetail : null,
    loadingDetail,
    busy,
    error,
    notice,
    registerShop,
    saveShopSettings,
    inviteMember,
    removeMember,
  };
}
