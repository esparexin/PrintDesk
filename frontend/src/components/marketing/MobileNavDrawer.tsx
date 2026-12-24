'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useDrawerScrollLock } from '../../hooks/useDrawerScrollLock';
import { AUTH_NAV_ROUTES, PRIMARY_MARKETING_NAV } from '../../lib/site/navigation';
import { Button, LinkButton } from '../ui/Button';

export interface MobileNavDrawerProps {
  authenticated: boolean;
}

/**
 * Accessible mobile/tablet navigation drawer with blurred backdrop, scroll lock, and focus return.
 */
export function MobileNavDrawer({ authenticated }: MobileNavDrawerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);

  const closeDrawer = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }, []);

  useDrawerScrollLock(open, overlayRef, navRef, closeDrawer);

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  return (
    <div className="flex items-center lg:hidden">
      <Button
        ref={triggerRef}
        variant="secondary"
        size="sm"
        aria-expanded={open}
        aria-controls="mobile-marketing-nav"
        aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
        onClick={() => setOpen((prev) => !prev)}
        className="min-h-11 min-w-11 shrink-0"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M4 7h16M4 12h16M4 17h16"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </Button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={overlayRef}
            className="fixed inset-0 z-50 flex justify-end bg-[var(--color-backdrop)] backdrop-blur-sm overscroll-none"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeDrawer();
            }}
          >
            <nav
              ref={navRef}
              id="mobile-marketing-nav"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation"
              className="flex h-dvh w-[min(100%,20rem)] flex-col overflow-y-auto overscroll-contain border-l border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-md)]"
            >
              <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-3">
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">Menu</span>
                <Button ref={closeRef} variant="secondary" size="sm" onClick={closeDrawer}>
                  Close
                </Button>
              </div>
              <ul className="mt-4 flex flex-col gap-1">
                {PRIMARY_MARKETING_NAV.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="flex min-h-11 items-center rounded-[var(--radius-md)] px-3 text-base font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-col gap-2.5 border-t border-[var(--color-border-subtle)] pt-4">
                {authenticated ? (
                  <LinkButton href={AUTH_NAV_ROUTES.dashboard} variant="primary" className="w-full">
                    Open Dashboard
                  </LinkButton>
                ) : (
                  <>
                    <LinkButton href={AUTH_NAV_ROUTES.login} variant="secondary" className="w-full">
                      Login
                    </LinkButton>
                    <LinkButton
                      href={AUTH_NAV_ROUTES.register}
                      variant="primary"
                      className="w-full"
                    >
                      Register Free
                    </LinkButton>
                  </>
                )}
              </div>
            </nav>
          </div>,
          document.body,
        )}
    </div>
  );
}
