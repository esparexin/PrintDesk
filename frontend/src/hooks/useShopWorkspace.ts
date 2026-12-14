'use client';

import { useCallback } from 'react';
import type { AddShopMemberInput, CreateShopInput, UpdateShopInput } from '@printdesk/contracts';
import { addShopMember, createShop, removeShopMember, updateShop } from '../lib/api/shops';
import { useAsyncMutation } from './useAsyncMutation';
import { useShopDetail } from './useShopDetail';
import { useShopInvitations } from './useShopInvitations';

/**
 * Coordinates shop registration, settings/lifecycle updates, invitations, and team management.
 */
export function useShopWorkspace(activeShopId: string | null, loadInvitations = true) {
  const { busy, error, notice, setError, setNotice, runMutation } = useAsyncMutation();
  const detailState = useShopDetail(activeShopId, setError, setNotice);
  const { shopDetail, loadingDetail, refreshDetail, commitDetail, commitMembers } = detailState;

  const inviteState = useShopInvitations({
    shopId: activeShopId,
    enabled: loadInvitations && shopDetail?.id === activeShopId && shopDetail.myRole === 'OWNER',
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
    shopDetail,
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
