'use client';

import { useCallback, useRef, useState } from 'react';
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
import { updateShopSummaryInSession } from '../lib/sessionStore';
import { useAbortableLoad, useAsyncMutation } from './useAsyncMutation';
import { useShopInvitations } from './useShopInvitations';

/**
 * Coordinates shop registration, settings/lifecycle updates, invitations, and team management.
 */
export function useShopWorkspace(activeShopId: string | null) {
  const [shopDetail, setShopDetail] = useState<ShopDetailDto | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailNonce, setDetailNonce] = useState(0);
  const { busy, error, notice, setError, setNotice, runMutation } = useAsyncMutation();
  const authoritativeRef = useRef<ShopDetailDto | null>(null);
  const refreshDetail = useCallback(() => {
    authoritativeRef.current = null;
    setDetailNonce((n) => n + 1);
  }, []);
  const commitDetail = useCallback(
    (next: ShopDetailDto, message?: string) => {
      authoritativeRef.current = next;
      setShopDetail(next);
      updateShopSummaryInSession(next);
      if (message) setNotice(message);
    },
    [setNotice],
  );
  const commitMembers = useCallback(
    (members: ShopMemberDto[], message: string) => {
      setShopDetail((prev) => {
        const next = prev ? { ...prev, members } : prev;
        if (next) authoritativeRef.current = next;
        return next;
      });
      setNotice(message);
    },
    [setNotice],
  );
  const loadDetail = useCallback(
    async (signal: AbortSignal) => {
      void detailNonce;
      if (!activeShopId || authoritativeRef.current?.id === activeShopId) return;
      setShopDetail((prev) => (prev?.id === activeShopId ? prev : null));
      setLoadingDetail(true);
      setError(null);
      const detail = await getShopDetail(activeShopId, { signal });
      authoritativeRef.current = detail;
      setShopDetail(detail);
    },
    [activeShopId, detailNonce, setError],
  );
  const doneLoading = useCallback(() => setLoadingDetail(false), []);

  useAbortableLoad({
    enabled: Boolean(activeShopId),
    fallbackError: 'Unable to load shop workspace.',
    onError: setError,
    onDone: doneLoading,
    load: loadDetail,
  });
  const inviteState = useShopInvitations({
    shopId: activeShopId,
    enabled: shopDetail?.id === activeShopId && shopDetail.myRole === 'OWNER',
    runMutation,
    onError: setError,
    onNotice: setNotice,
  });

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
      const msg =
        input.archived !== undefined
          ? input.archived
            ? 'Shop archived.'
            : 'Shop restored.'
          : 'Shop settings updated.';
      await runMutation(
        async () => commitDetail(await updateShop(activeShopId, input), msg),
        'Unable to update shop settings.',
      );
    },
    [activeShopId, commitDetail, runMutation],
  );
  const updateMemberRole = useCallback(
    (input: AddShopMemberInput) =>
      activeShopId
        ? runMutation(
            async () =>
              commitMembers(
                await addShopMember(activeShopId, input),
                `Updated role for ${input.email} to ${input.role}.`,
              ),
            'Unable to update member role.',
          )
        : Promise.resolve(false),
    [activeShopId, commitMembers, runMutation],
  );
  const removeMember = useCallback(
    async (memberId: string) => {
      if (!activeShopId) return;
      await runMutation(
        async () =>
          commitMembers(await removeShopMember(activeShopId, memberId), 'Member access removed.'),
        'Unable to remove member.',
      );
    },
    [activeShopId, commitMembers, runMutation],
  );
  return {
    shopDetail: activeShopId ? shopDetail : null,
    loadingDetail,
    busy,
    error,
    notice,
    refreshDetail,
    invitations: inviteState.invitations,
    registerShop,
    saveShopSettings,
    sendInvitation: inviteState.sendInvitation,
    revokeInvitation: inviteState.revokeInvitation,
    updateMemberRole,
    removeMember,
  };
}
