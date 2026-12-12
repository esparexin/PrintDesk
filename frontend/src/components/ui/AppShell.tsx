import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from './Button';

export interface AppShellProps {
  title?: string;
  userEmail?: string | null;
  onLogout?: () => void;
  children?: ReactNode;
}

/**
 * Shared Studio Paper application shell ensuring 44px touch targets and overflow-free layout.
 */
export function AppShell({ title = 'PrintDesk', userEmail, onLogout, children }: AppShellProps) {
  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <header className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5 rounded-[var(--radius-md)] px-1 text-base font-semibold tracking-tight text-[var(--color-text-primary)]"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none">
              <rect width="24" height="24" rx="5" fill="#18181b" />
              <path d="M7 5.5h7l3 3v10H7v-13z" fill="#ffffff" />
              <path d="M14 5.5v3h3" fill="#1d4ed8" />
            </svg>
            <span>{title}</span>
          </Link>

          {userEmail && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="max-w-[200px] truncate text-sm text-[var(--color-text-secondary)] sm:max-w-xs">
                {userEmail}
              </span>
              {onLogout && (
                <Button variant="secondary" onClick={onLogout}>
                  Sign out
                </Button>
              )}
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
