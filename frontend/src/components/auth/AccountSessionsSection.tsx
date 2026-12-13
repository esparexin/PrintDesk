'use client';

import { useState } from 'react';
import type { SessionSummaryDto } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBadge } from '../ui/StatusBadge';

export interface AccountSessionsSectionProps {
  sessions: SessionSummaryDto[];
  loading: boolean;
  busy: boolean;
  onRefresh: () => void;
  onRevokeSession: (sessionId: string) => Promise<boolean>;
  onRevokeOthers: () => Promise<boolean>;
}

function formatSessionTime(iso: string): string {
  return new Date(iso).toLocaleString();
}

/**
 * Displays active authenticated sessions and lets the operator revoke other devices safely.
 */
export function AccountSessionsSection({
  sessions,
  loading,
  busy,
  onRefresh,
  onRevokeSession,
  onRevokeOthers,
}: AccountSessionsSectionProps) {
  const [confirmTarget, setConfirmTarget] = useState<'others' | SessionSummaryDto | null>(null);
  const otherCount = sessions.filter((item) => !item.isCurrent).length;

  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
            Active sessions
          </h3>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Review signed-in browsers and sign out other devices.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={loading || busy} onClick={onRefresh}>
            Refresh
          </Button>
          <Button
            variant="danger"
            disabled={loading || busy || otherCount === 0}
            onClick={() => setConfirmTarget('others')}
          >
            Sign out other devices
          </Button>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Loading active sessions..." />
      ) : sessions.length === 0 ? (
        <EmptyState bordered={false} description="No active sessions found." />
      ) : (
        <ul className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)]">
          {sessions.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">
                  {item.isCurrent ? 'Current device session' : 'Signed-in session'}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Signed in {formatSessionTime(item.createdAt)} · Expires{' '}
                  {formatSessionTime(item.expiresAt)}
                </p>
              </div>
              {item.isCurrent ? (
                <StatusBadge tone="accent">Current</StatusBadge>
              ) : (
                <Button variant="secondary" disabled={busy} onClick={() => setConfirmTarget(item)}>
                  Sign out device
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title={confirmTarget === 'others' ? 'Sign out other devices?' : 'Sign out this session?'}
        description={
          confirmTarget === 'others'
            ? 'All other active sessions for your account will be signed out immediately.'
            : 'That device will need to verify with an email code to sign in again.'
        }
        confirmLabel={confirmTarget === 'others' ? 'Sign out other devices' : 'Sign out device'}
        busy={busy}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => {
          const target = confirmTarget;
          void (async () => {
            const ok =
              target === 'others'
                ? await onRevokeOthers()
                : target
                  ? await onRevokeSession(target.id)
                  : false;
            if (ok) setConfirmTarget(null);
          })();
        }}
      />
    </Panel>
  );
}
