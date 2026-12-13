'use client';

import { useCallback, useState } from 'react';
import type { AcceptStaffInvitationInput, StaffInvitationDto } from '@printdesk/contracts';
import { acceptStaffInvitation, declineStaffInvitation, listMyInvitations } from '../lib/api/shops';
import { upsertMembershipInSession } from '../lib/sessionStore';
import { useAbortableLoad, useAsyncMutation } from './useAsyncMutation';

/**
 * Loads pending staff invitations matching the user's email and handles accept/decline actions.
 */
export function useMyInvitations() {
  const [invitations, setInvitations] = useState<StaffInvitationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [urlToken, setUrlToken] = useState<string | null>(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('invite')
      : null,
  );
  const { busy, error, notice, setError, setNotice, runMutation } = useAsyncMutation();

  const load = useCallback(async (signal: AbortSignal) => {
    const res = await listMyInvitations({ signal });
    if (!signal.aborted) setInvitations(res.items);
  }, []);

  const done = useCallback(() => setLoading(false), []);

  useAbortableLoad({
    enabled: true,
    fallbackError: 'Unable to check pending invitations.',
    onError: setError,
    onDone: done,
    load,
  });

  const accept = (input: AcceptStaffInvitationInput) =>
    runMutation(async () => {
      const res = await acceptStaffInvitation(input);
      upsertMembershipInSession(res.membership, res.activeShopId);
      setInvitations((prev) => prev.filter((i) => i.shopId !== res.membership.shopId));
      setUrlToken(null);
      setNotice(`Joined "${res.membership.shopName}" as ${res.membership.role}.`);
    }, 'Unable to accept staff invitation.');

  const decline = (invitationId: string) =>
    runMutation(async () => {
      const res = await declineStaffInvitation(invitationId);
      setInvitations(res.items);
      setNotice('Invitation declined.');
    }, 'Unable to decline staff invitation.');

  return { invitations, loading, urlToken, busy, error, notice, accept, decline };
}
