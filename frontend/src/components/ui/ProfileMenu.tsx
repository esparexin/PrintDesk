'use client';

import { useEffect, useRef, useState } from 'react';

export interface ProfileMenuProps {
  userEmail: string;
  onOpenAccount?: (() => void) | undefined;
  onLogout?: (() => void) | undefined;
}

/** Compact header account dropdown keeping account access and Sign out accessible cleanly. */
export function ProfileMenu({ userEmail, onOpenAccount, onLogout }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const firstItem = rootRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
    firstItem?.focus();
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const shortLabel = userEmail.split('@')[0] || userEmail;

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${shortLabel} — Account menu (${userEmail})`}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-11 max-w-[170px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] sm:max-w-[230px]"
      >
        <span className="truncate">{shortLabel}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-secondary)]"
          fill="none"
        >
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <div
        role="menu"
        hidden={!open}
        className="absolute right-0 z-30 mt-1.5 w-60 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2 shadow-[var(--shadow-md)]"
      >
        <p className="truncate border-b border-[var(--color-border-subtle)] px-2 py-1.5 text-xs text-[var(--color-text-secondary)]">
          {userEmail}
        </p>
        {onOpenAccount && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenAccount();
            }}
            className="mt-1 flex min-h-11 w-full cursor-pointer items-center rounded-[var(--radius-md)] px-2.5 text-left text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
          >
            Account &amp; security
          </button>
        )}
        {onLogout && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="mt-1 flex min-h-11 w-full cursor-pointer items-center rounded-[var(--radius-md)] px-2.5 text-left text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
          >
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}
