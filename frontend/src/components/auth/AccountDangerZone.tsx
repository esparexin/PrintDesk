'use client';

import { useState } from 'react';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';

export interface AccountDangerZoneProps {
  userEmail: string;
  busy: boolean;
  error?: string | null | undefined;
  onClearError?: (() => void) | undefined;
  onDeleteAccount: (confirmEmail: string) => Promise<boolean>;
}

/** Provides DPDP erasure / self-service account deletion with explicit email confirmation. */
export function AccountDangerZone({
  userEmail,
  busy,
  error,
  onClearError,
  onDeleteAccount,
}: AccountDangerZoneProps) {
  const [open, setOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const normalizedTarget = userEmail.trim().toLowerCase();
  const matches = confirmEmail.trim().toLowerCase() === normalizedTarget;

  return (
    <Panel className="flex flex-col gap-3 border-[var(--color-danger-border)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--color-danger)]">Delete account</h3>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Permanently deactivates your login, clears personal profile identifiers, and revokes all
            sessions. Active shop owners must delete their shop in Shop Settings first.
          </p>
        </div>
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={busy}
          onClick={() => {
            onClearError?.();
            setConfirmEmail('');
            setOpen(true);
          }}
        >
          Delete account
        </Button>
      </div>

      <ConfirmDialog
        open={open}
        title="Delete your PrintDesk account?"
        description="This immediately signs you out across all devices, removes your name and email from your account profile, and ends staff memberships. Legal acceptances and invoice audit IDs required under Indian law remain archived without personal profile access."
        confirmLabel="Permanently delete account"
        confirmTone="danger"
        busy={busy}
        confirmDisabled={!matches}
        error={open ? error : null}
        onConfirm={() => {
          if (matches && !busy) {
            void onDeleteAccount(confirmEmail.trim().toLowerCase()).then((ok) => {
              if (ok) setOpen(false);
            });
          }
        }}
        onClose={() => setOpen(false)}
      >
        <FormField
          id="confirm-delete-account-email"
          label={`Type ${userEmail} to confirm`}
          value={confirmEmail}
          onChange={(e) => setConfirmEmail(e.target.value)}
          placeholder={userEmail}
          autoComplete="off"
        />
      </ConfirmDialog>
    </Panel>
  );
}
