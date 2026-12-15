'use client';

import { useState } from 'react';
import type { AcceptStaffInvitationInput, StaffInvitationDto } from '@printdesk/contracts';
import { useLegalAgreements } from '../../hooks/useLegalAgreements';
import { AgreementAcceptanceControl } from '../legal/AgreementAcceptanceControl';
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
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const hasPending = invitations.length > 0 || Boolean(urlToken);
  const agreements = useLegalAgreements({ role: 'OPERATOR', enabled: hasPending });

  if (!error && !notice && !hasPending) return null;

  const handleAccept = async (input: AcceptStaffInvitationInput) => {
    if (!acceptedTerms) {
      setConsentError(
        'Please accept the Staff Confidentiality & Customer File Protection Agreement first.',
      );
      return;
    }
    setConsentError(null);
    await onAccept({
      ...input,
      ...(agreements.acceptedInput ? { acceptedAgreements: agreements.acceptedInput } : {}),
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {error && <StatusBanner tone="error" message={error} />}
      {notice && <StatusBanner tone="success" message={notice} />}

      {hasPending && (
        <AgreementAcceptanceControl
          id="staff-invite-agreements"
          checked={acceptedTerms}
          disabled={busy}
          documents={agreements.status?.requiredDocuments ?? []}
          error={consentError ?? agreements.error}
          label="I agree to keep all customer documents confidential and refrain from unauthorized downloads, screenshots, copying, or external sharing."
          onChange={(checked) => {
            setAcceptedTerms(checked);
            if (checked) setConsentError(null);
          }}
        />
      )}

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
          <Button disabled={busy} onClick={() => void handleAccept({ token: urlToken })}>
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
            <Button disabled={busy} onClick={() => void handleAccept({ invitationId: inv.id })}>
              Accept invite
            </Button>
          </div>
        </Panel>
      ))}
    </div>
  );
}
