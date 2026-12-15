'use client';

import { useState } from 'react';
import type { LegalAgreementStatusResponse } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { AgreementAcceptanceControl } from './AgreementAcceptanceControl';

export interface AgreementGatePanelProps {
  status: LegalAgreementStatusResponse;
  busy: boolean;
  error: string | null;
  onAccept: () => Promise<boolean>;
}

/** Blocking workspace gate requiring explicit acceptance when agreements are missing or updated. */
export function AgreementGatePanel({ status, busy, error, onAccept }: AgreementGatePanelProps) {
  const [checked, setChecked] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleAccept = async () => {
    if (!checked) {
      setLocalError('Please confirm acceptance before accessing customer files.');
      return;
    }
    setLocalError(null);
    await onAccept();
  };

  return (
    <Panel className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
          Agreement acceptance required
        </h2>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Review and accept the current PrintDesk terms and customer file confidentiality
          obligations for your {status.role.toLowerCase()} role before viewing or printing customer
          requests.
        </p>
      </div>
      {(error || localError) && (
        <StatusBanner tone="error" message={(localError ?? error) as string} />
      )}
      <AgreementAcceptanceControl
        id="workspace-agreement-accept"
        checked={checked}
        disabled={busy}
        documents={status.requiredDocuments}
        label="I have read and agree to the PrintDesk Terms, Privacy Policy, and Customer File Confidentiality Agreement."
        onChange={(next) => {
          setChecked(next);
          if (next) setLocalError(null);
        }}
      />
      <div>
        <Button type="button" disabled={busy} onClick={() => void handleAccept()}>
          {busy ? 'Recording acceptance...' : 'Accept and continue'}
        </Button>
      </div>
    </Panel>
  );
}
