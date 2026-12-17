'use client';

import { useRef, useState } from 'react';
import type { RequestEmailChangeResponse } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';

export interface AccountEmailChangeCardProps {
  currentEmail: string;
  busy: boolean;
  pendingChange: RequestEmailChangeResponse | null;
  fieldErrors: Record<string, string>;
  onClearFieldError?: ((field: string) => void) | undefined;
  onStart: (newEmail: string) => Promise<boolean>;
  onConfirm: (input: {
    newEmail: string;
    currentEmailCode: string;
    newEmailCode: string;
  }) => Promise<boolean>;
  onCancel: () => void;
}

/**
 * Guides an authenticated user through dual-OTP current + new email verification.
 */
export function AccountEmailChangeCard(props: AccountEmailChangeCardProps) {
  const { currentEmail, busy, pendingChange, fieldErrors, onClearFieldError } = props;
  const { onStart, onConfirm, onCancel } = props;
  const [newEmail, setNewEmail] = useState('');
  const [currentCode, setCurrentCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const newEmailRef = useRef<HTMLInputElement>(null);
  const currentCodeRef = useRef<HTMLInputElement>(null);
  const newCodeRef = useRef<HTMLInputElement>(null);

  const onInput = (setter: (v: string) => void, field: string) => (value: string) => {
    setter(value);
    onClearFieldError?.(field);
  };

  return (
    <Panel>
      {!pendingChange ? (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void onStart(newEmail).then((ok) => {
              if (!ok) return newEmailRef.current?.focus();
              setCurrentCode('');
              setNewCode('');
            });
          }}
        >
          <div>
            <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
              Change login email
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Verification codes are sent to both {currentEmail} and the new address.
            </p>
          </div>
          <FormField
            ref={newEmailRef}
            id="account-new-email"
            label="New email address"
            type="email"
            value={newEmail}
            onChange={(e) => onInput(setNewEmail, 'newEmail')(e.target.value)}
            error={fieldErrors.newEmail}
            placeholder="new@example.com"
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>
              Send verification codes
            </Button>
          </div>
        </form>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void onConfirm({
              newEmail: pendingChange.newEmail,
              currentEmailCode: currentCode,
              newEmailCode: newCode,
            }).then((ok) => {
              if (!ok) {
                const ref =
                  fieldErrors.currentEmailCode || !currentCode.trim() ? currentCodeRef : newCodeRef;
                return ref.current?.focus();
              }
              setNewEmail('');
              setCurrentCode('');
              setNewCode('');
            });
          }}
        >
          <div>
            <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
              Confirm email change
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Enter codes sent to {currentEmail} and {pendingChange.newEmail}.
            </p>
          </div>
          <FormField
            ref={currentCodeRef}
            id="account-current-otp"
            label={`Code sent to ${currentEmail}`}
            inputMode="numeric"
            maxLength={6}
            value={currentCode}
            onChange={(e) => onInput(setCurrentCode, 'currentEmailCode')(e.target.value)}
            error={fieldErrors.currentEmailCode}
            placeholder="6-digit code"
          />
          <FormField
            ref={newCodeRef}
            id="account-new-otp"
            label={`Code sent to ${pendingChange.newEmail}`}
            inputMode="numeric"
            maxLength={6}
            value={newCode}
            onChange={(e) => onInput(setNewCode, 'newEmailCode')(e.target.value)}
            error={fieldErrors.newEmailCode}
            placeholder="6-digit code"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Confirm email change
            </Button>
          </div>
        </form>
      )}
    </Panel>
  );
}
