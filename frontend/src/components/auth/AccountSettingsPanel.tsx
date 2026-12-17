'use client';

import { useRef, useState } from 'react';
import type { AuthUserDto } from '@printdesk/contracts';
import { useAccountSettings } from '../../hooks/useAccountSettings';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { AccountDangerZone } from './AccountDangerZone';
import { AccountEmailChangeCard } from './AccountEmailChangeCard';
import { AccountSessionsSection } from './AccountSessionsSection';

export interface AccountSettingsPanelProps {
  user: AuthUserDto;
}

/**
 * Provides authenticated profile management, dual-OTP email replacement, and session revocation.
 */
export function AccountSettingsPanel({ user }: AccountSettingsPanelProps) {
  const account = useAccountSettings();
  const [name, setName] = useState(user.name ?? '');
  const nameRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-semibold text-[var(--color-text-primary)]">
          Account &amp; Security
        </h2>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Manage your profile name, login email, and active devices.
        </p>
      </div>

      {account.error && <StatusBanner tone="error" message={account.error} />}
      {account.notice && <StatusBanner tone="success" message={account.notice} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel>
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void account.saveProfile(name).then((ok) => {
                if (ok) setName((prev) => prev.trim());
                else nameRef.current?.focus();
              });
            }}
          >
            <div>
              <h3 className="text-base font-semibold text-[var(--color-text-primary)]">Profile</h3>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Signed in as {user.email}
              </p>
            </div>
            <FormField
              ref={nameRef}
              id="account-display-name"
              label="Display name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                account.clearFieldError('name');
              }}
              maxLength={80}
              error={account.fieldErrors.name}
              placeholder="Your name"
            />
            <div className="flex justify-end">
              <Button type="submit" disabled={account.busy}>
                Save name
              </Button>
            </div>
          </form>
        </Panel>

        <AccountEmailChangeCard
          currentEmail={user.email}
          busy={account.busy}
          pendingChange={account.pendingChange}
          fieldErrors={account.fieldErrors}
          onClearFieldError={account.clearFieldError}
          onStart={account.startEmailChange}
          onConfirm={account.finishEmailChange}
          onCancel={account.cancelEmailChange}
        />
      </div>

      <AccountSessionsSection
        sessions={account.sessions}
        loading={account.loadingSessions}
        busy={account.busy}
        onRefresh={account.refreshSessions}
        onRevokeSession={account.revokeSession}
        onRevokeOthers={account.revokeOthers}
      />

      <AccountDangerZone
        userEmail={user.email}
        busy={account.busy}
        error={account.error}
        onClearError={account.clearError}
        onDeleteAccount={account.deleteAccount}
      />
    </div>
  );
}
