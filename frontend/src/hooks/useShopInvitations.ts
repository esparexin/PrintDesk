'use client';

import { useCallback, useState } from 'react';
import type { AddShopMemberInput, StaffInvitationDto } from '@printdesk/contracts';
import { createShopInvitation, listShopInvitations, revokeShopInvitation } from '../lib/api/shops';
import { useAbortableLoad } from './useAsyncMutation';

/**
 * Loads and mutates owner-only 24-hour staff invitations for the active shop.
 */
export function useShopInvitations(options: {
  shopId: string | null;
  enabled: boolean;
  runMutation: (action: () => Promise<void>, fallback: string) => Promise<boolean>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const { shopId, enabled, runMutation, onError, onNotice } = options;
  const [invitations, setInvitations] = useState<StaffInvitationDto[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!shopId) return;
      const res = await listShopInvitations(shopId, { signal });
      if (!signal.aborted) setInvitations(res.items);
    },
    [shopId],
  );

  const done = useCallback(() => setLoading(false), []);

  useAbortableLoad({
    enabled: Boolean(shopId && enabled),
    fallbackError: 'Unable to load invitations.',
    onError,
    onDone: done,
    load,
  });

  const sendInvitation = (input: AddShopMemberInput) => {
    if (!shopId) return Promise.resolve(false);
    return runMutation(async () => {
      const created = await createShopInvitation(shopId, input);
      setInvitations((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      onNotice(`Sent 24-hour invitation to ${created.email}.`);
    }, 'Unable to send staff invitation.');
  };

  const revokeInvitation = (invitationId: string) => {
    if (!shopId) return Promise.resolve(false);
    return runMutation(async () => {
      const res = await revokeShopInvitation(shopId, invitationId);
      setInvitations(res.items);
      onNotice('Invitation revoked.');
    }, 'Unable to revoke invitation.');
  };

  return {
    invitations: enabled && shopId ? invitations : [],
    loading,
    sendInvitation,
    revokeInvitation,
  };
}
