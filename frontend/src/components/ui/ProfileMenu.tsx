'use client';

import { useEffect, useRef, useState } from 'react';

export interface ProfileMenuProps {
  userEmail: string;
  onOpenAccount?: (() => void) | undefined;
  onOpenHelp?: (() => void) | undefined;
  onLogout?: (() => void) | undefined;
}

/** Header account dropdown keeping Account & Security, Help & Support, and Sign out accessible. */
export function ProfileMenu({ userEmail, onOpenAccount, onOpenHelp, onLogout }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const menuItems = () =>
      Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
    menuItems()[0]?.focus();
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const items = menuItems();
      const idx = items.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (event.key === 'ArrowDown' && items.length > 0) {
        event.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (event.key === 'ArrowUp' && items.length > 0) {
        event.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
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
  const itemClass =
    'mt-1 flex min-h-11 w-full cursor-pointer items-center rounded-[var(--radius-md)] px-2.5 text-left text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]';

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${shortLabel} — Account menu (${userEmail})`}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-11 max-w-[116px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] sm:max-w-[220px] sm:px-3"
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
        className="absolute right-0 z-30 mt-1.5 w-60 max-w-[calc(100dvw-1.5rem)] rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2 shadow-[var(--shadow-md)]"
      >
        <p className="truncate border-b border-[var(--color-border-subtle)] px-2 py-1.5 text-xs text-[var(--color-text-secondary)]">
          {userEmail}
        </p>
        {onOpenAccount && (
          <button
            type="button"
            role="menuitem"
            onClick={() => (setOpen(false), onOpenAccount())}
            className={itemClass}
          >
            Account &amp; Security
          </button>
        )}
        {onOpenHelp && (
          <button
            type="button"
            role="menuitem"
            onClick={() => (setOpen(false), onOpenHelp())}
            className={itemClass}
          >
            Help &amp; Support
          </button>
        )}
        {onLogout && (
          <button
            type="button"
            role="menuitem"
            onClick={() => (setOpen(false), onLogout())}
            className={itemClass}
          >
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}
