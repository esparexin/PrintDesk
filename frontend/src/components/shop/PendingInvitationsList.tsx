'use client';

import type { StaffInvitationDto } from '@printdesk/contracts';
import { Button } from '../ui/Button';

export interface PendingInvitationsListProps {
  invitations: StaffInvitationDto[];
  busy: boolean;
  onRevoke: (invitationId: string) => Promise<boolean>;
}

/**
 * Renders owner-visible shop invitations with status, 24h expiry timestamp, and revoke action.
 */
export function PendingInvitationsList({
  invitations,
  busy,
  onRevoke,
}: PendingInvitationsListProps) {
  if (invitations.length === 0) return null;

  return (
    <div className="mt-5 border-t border-[var(--color-border-subtle)] pt-4">
      <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">Staff invitations</h3>
      <ul className="mt-2 divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)]">
        {invitations.map((inv) => (
          <li
            key={inv.id}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
          >
            <div>
              <p className="font-medium text-[var(--color-text-primary)]">
                {inv.email} · {inv.role}
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Status: {inv.status} · Expires {new Date(inv.expiresAt).toLocaleString()}
              </p>
            </div>
            {inv.status === 'PENDING' && (
              <Button variant="secondary" disabled={busy} onClick={() => void onRevoke(inv.id)}>
                Revoke
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
