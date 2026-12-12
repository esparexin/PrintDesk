'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AddShopMemberInput,
  CreateShopInput,
  ShopDetailDto,
  ShopMemberDto,
  UpdateShopInput,
} from '@printdesk/contracts';
import {
  addShopMember,
  createShop,
  getShopDetail,
  removeShopMember,
  updateShop,
} from '../lib/api/shops';
import { isRequestAbortedError } from '../lib/apiClient';
import { resolveAuthOrUiError, updateShopSummaryInSession } from '../lib/sessionStore';

/**
 * Coordinates shop registration, settings updates, and team management with cancellation and mutation reuse.
 */
export function useShopWorkspace(activeShopId: string | null) {
  const [shopDetail, setShopDetail] = useState<ShopDetailDto | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const mutatingRef = useRef(false);
  const authoritativeRef = useRef<ShopDetailDto | null>(null);

  const commitDetail = useCallback((next: ShopDetailDto, message?: string) => {
    authoritativeRef.current = next;
    setShopDetail(next);
    updateShopSummaryInSession(next);
    if (message) setNotice(message);
  }, []);

  const commitMembers = useCallback((members: ShopMemberDto[], message: string) => {
    setShopDetail((prev) => {
      const next = prev ? { ...prev, members } : prev;
      if (next) authoritativeRef.current = next;
      return next;
    });
    setNotice(message);
  }, []);

  useEffect(() => {
    if (!activeShopId || authoritativeRef.current?.id === activeShopId) return;
    const controller = new AbortController();
    void (async () => {
      setShopDetail((prev) => (prev?.id === activeShopId ? prev : null));
      setLoadingDetail(true);
      setError(null);
      try {
        const detail = await getShopDetail(activeShopId, { signal: controller.signal });
        if (!controller.signal.aborted) {
          authoritativeRef.current = detail;
          setShopDetail(detail);
        }
      } catch (err) {
        if (!isRequestAbortedError(err) && !controller.signal.aborted) {
          const msg = resolveAuthOrUiError(err, 'Unable to load shop workspace.');
          if (msg) setError(msg);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingDetail(false);
      }
    })();
    return () => controller.abort();
  }, [activeShopId]);

  const runMutation = useCallback(async (action: () => Promise<void>, fallback: string) => {
    if (mutatingRef.current) return false;
    mutatingRef.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      return true;
    } catch (err) {
      const msg = resolveAuthOrUiError(err, fallback);
      if (msg) setError(msg);
      return false;
    } finally {
      mutatingRef.current = false;
      setBusy(false);
    }
  }, []);

  const registerShop = useCallback(
    (input: CreateShopInput) =>
      runMutation(async () => {
        const created = await createShop(input);
        commitDetail(created, `Registered shop "${created.name}".`);
      }, 'Unable to create shop.'),
    [commitDetail, runMutation],
  );

  const saveShopSettings = useCallback(
    async (input: UpdateShopInput) => {
      if (!activeShopId) return;
      await runMutation(
        async () => commitDetail(await updateShop(activeShopId, input), 'Shop settings updated.'),
        'Unable to update shop settings.',
      );
    },
    [activeShopId, commitDetail, runMutation],
  );

  const inviteMember = useCallback(
    async (input: AddShopMemberInput) => {
      if (!activeShopId) return false;
      return runMutation(async () => {
        const members = await addShopMember(activeShopId, input);
        commitMembers(members, `Saved access for ${input.email}.`);
      }, 'Unable to add shop member.');
    },
    [activeShopId, commitMembers, runMutation],
  );

  const removeMember = useCallback(
    async (memberId: string) => {
      if (!activeShopId) return;
      await runMutation(async () => {
        const members = await removeShopMember(activeShopId, memberId);
        commitMembers(members, 'Member access removed.');
      }, 'Unable to remove member.');
    },
    [activeShopId, commitMembers, runMutation],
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
