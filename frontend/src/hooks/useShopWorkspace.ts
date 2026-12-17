'use client';

import { useCallback, useMemo } from 'react';
import type {
  AddShopMemberInput,
  CreateShopInput,
  ShopDetailDto,
  ShopLogoMimeType,
  UpdateShopInput,
  UpdateShopProfileInput,
} from '@printdesk/contracts';
import {
  addShopMember,
  createShop,
  deleteShop,
  deleteShopLogo,
  removeShopMember,
  updateShop,
  updateShopProfile,
  uploadShopLogoAsset,
} from '../lib/api/shops';
import { useAsyncMutation } from './useAsyncMutation';
import { useShopDetail } from './useShopDetail';
import { useShopInvitations } from './useShopInvitations';

/**
 * Coordinates shop registration, settings/lifecycle updates, invitations, and team management.
 */
export function useShopWorkspace(activeShopId: string | null, loadInvitations = true) {
  const { busy, error, notice, fieldErrors, setError, setNotice, setFieldErrors, runMutation } =
    useAsyncMutation();
  const detailState = useShopDetail(activeShopId, setError, setNotice);
  const { shopDetail, loadingDetail, refreshDetail, commitDetail, commitMembers } = detailState;

  const inviteState = useShopInvitations({
    shopId: activeShopId,
    enabled: loadInvitations && shopDetail?.id === activeShopId && shopDetail.myRole === 'OWNER',
    runMutation,
    onError: setError,
    onNotice: setNotice,
  });

  const runWithShopId = useCallback(
    async (task: (shopId: string) => Promise<void>, fallbackError: string): Promise<boolean> => {
      if (!activeShopId) return false;
      return runMutation(() => task(activeShopId), fallbackError);
    },
    [activeShopId, runMutation],
  );

  const runDetail = useCallback(
    (task: (id: string) => Promise<ShopDetailDto>, msg: string, err: string) =>
      runWithShopId(async (id) => commitDetail(await task(id), msg), err),
    [commitDetail, runWithShopId],
  );

  const actions = useMemo(
    () => ({
      registerShop: (input: CreateShopInput) =>
        runMutation(async () => {
          const created = await createShop(input);
          commitDetail(created, `Registered shop "${created.name}".`);
        }, 'Unable to create shop.'),
      saveShopSettings: async (input: UpdateShopInput): Promise<boolean> => {
        const msg =
          input.archived === true
            ? 'Shop archived.'
            : input.archived === false
              ? 'Shop restored.'
              : 'Shop settings updated.';
        return runDetail((id) => updateShop(id, input), msg, 'Unable to update shop settings.');
      },
      saveShopProfile: (input: UpdateShopProfileInput) =>
        runDetail(
          (id) => updateShopProfile(id, input),
          'Shop profile saved.',
          'Unable to update shop profile.',
        ),
      uploadShopLogo: (file: File, mimeType: ShopLogoMimeType) =>
        runDetail(
          (id) => uploadShopLogoAsset(id, file, mimeType),
          'Shop logo updated.',
          'Unable to upload shop logo.',
        ),
      removeShopLogo: () =>
        runDetail(deleteShopLogo, 'Shop logo removed.', 'Unable to remove shop logo.'),
      deleteActiveShop: (confirmText: string) =>
        runWithShopId(async (id) => {
          await deleteShop(id, { confirmText });
          setNotice('Shop deleted.');
        }, 'Unable to delete shop.'),
      updateMemberRole: (input: AddShopMemberInput) =>
        runWithShopId(
          async (id) =>
            commitMembers(
              await addShopMember(id, input),
              `Updated role for ${input.email} to ${input.role}.`,
            ),
          'Unable to update member role.',
        ),
      removeMember: (memberId: string): Promise<boolean> =>
        runWithShopId(
          async (id) =>
            commitMembers(await removeShopMember(id, memberId), 'Member access removed.'),
          'Unable to remove member.',
        ),
    }),
    [commitDetail, commitMembers, runDetail, runMutation, runWithShopId, setNotice],
  );

  return {
    shopDetail,
    loadingDetail,
    busy,
    error,
    notice,
    fieldErrors,
    clearError: () => setError(null),
    clearFieldErrors: () => setFieldErrors({}),
    refreshDetail,
    invitations: inviteState.invitations,
    ...actions,
    sendInvitation: inviteState.sendInvitation,
    revokeInvitation: inviteState.revokeInvitation,
  };
}
