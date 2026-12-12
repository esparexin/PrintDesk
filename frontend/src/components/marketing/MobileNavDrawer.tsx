'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AUTH_NAV_ROUTES, PRIMARY_MARKETING_NAV } from '../../lib/site/navigation';
import { Button, LinkButton } from '../ui/Button';
import { useOptionalAuthState } from './HeaderAuthActions';

/**
 * Accessible mobile/tablet navigation drawer with Escape, backdrop close, scroll lock, and focus return.
 */
export function MobileNavDrawer() {
  const [open, setOpen] = useState(false);
  const authenticated = useOptionalAuthState();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function closeDrawer() {
    setOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }

  return (
    <div className="flex items-center gap-2 lg:hidden">
      <LinkButton
        href={authenticated ? AUTH_NAV_ROUTES.dashboard : AUTH_NAV_ROUTES.register}
        variant="primary"
        className="px-3 text-xs sm:px-4 sm:text-sm"
      >
        {authenticated ? 'Dashboard' : 'Register Free'}
      </LinkButton>

      <Button
        ref={triggerRef}
        variant="secondary"
        aria-expanded={open}
        aria-controls="mobile-marketing-nav"
        aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
        onClick={() => setOpen((prev) => !prev)}
        className="px-3"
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
            className="fixed inset-0 z-50 flex justify-end bg-[#101828]/45"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeDrawer();
            }}
          >
            <nav
              id="mobile-marketing-nav"
              aria-label="Mobile navigation"
              className="flex h-dvh w-[min(100%,20rem)] flex-col overflow-y-auto border-l border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-5"
            >
              <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-3">
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">Menu</span>
                <Button
                  ref={closeRef}
                  variant="secondary"
                  aria-label="Close menu"
                  onClick={closeDrawer}
                >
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

              <div className="mt-6 flex flex-col gap-3 border-t border-[var(--color-border-subtle)] pt-5">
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
