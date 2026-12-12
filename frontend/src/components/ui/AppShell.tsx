import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from './Button';

export interface AppShellProps {
  title?: string;
  userEmail?: string | null;
  onLogout?: () => void;
  children: ReactNode;
}

/**
 * Shared responsive page shell keeping navigation uncluttered and overflow-free.
 */
export function AppShell({ title = 'PrintDesk', userEmail, onLogout, children }: AppShellProps) {
  return (
    <div className="min-h-screen bg-[var(--color-surface-muted)]">
      <header className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="text-base font-semibold tracking-tight text-[var(--color-text-primary)]"
          >
            {title}
          </Link>
          {userEmail && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-[var(--color-text-secondary)]">{userEmail}</span>
              {onLogout && (
                <Button variant="secondary" onClick={onLogout}>
                  Sign out
                </Button>
              )}
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
