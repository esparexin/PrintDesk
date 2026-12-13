'use client';

import type { AcceptStaffInvitationInput, StaffInvitationDto } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';

export interface PendingMyInvitesBannerProps {
  invitations: StaffInvitationDto[];
  urlToken: string | null;
  busy: boolean;
  error: string | null;
  notice: string | null;
  onAccept: (input: AcceptStaffInvitationInput) => Promise<boolean>;
  onDecline: (invitationId: string) => Promise<boolean>;
}

/**
 * Surfaces 24-hour staff invitations addressed to the signed-in user for explicit acceptance.
 */
export function PendingMyInvitesBanner({
  invitations,
  urlToken,
  busy,
  error,
  notice,
  onAccept,
  onDecline,
}: PendingMyInvitesBannerProps) {
  if (!error && !notice && invitations.length === 0 && !urlToken) return null;

  return (
    <div className="flex flex-col gap-3">
      {error && <StatusBanner tone="error" message={error} />}
      {notice && <StatusBanner tone="success" message={notice} />}

      {urlToken && (
        <Panel className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)]">
              Shop invitation link detected
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Accept this invitation to join the print shop with your verified email account.
            </p>
          </div>
          <Button disabled={busy} onClick={() => void onAccept({ token: urlToken })}>
            Accept invitation
          </Button>
        </Panel>
      )}

      {invitations.map((inv) => (
        <Panel key={inv.id} className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)]">
              Invitation to {inv.shopName} ({inv.role})
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Invited by {inv.invitedByEmail ?? 'shop owner'} · Expires{' '}
              {new Date(inv.expiresAt).toLocaleString()}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => void onDecline(inv.id)}>
              Decline
            </Button>
            <Button disabled={busy} onClick={() => void onAccept({ invitationId: inv.id })}>
              Accept invite
            </Button>
          </div>
        </Panel>
      ))}
    </div>
  );
}
