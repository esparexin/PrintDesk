'use client';

import { useEffect, useState, type ReactNode } from 'react';

export interface StickyActionFooterProps {
  children: ReactNode;
  header?: ReactNode | undefined;
  summary?: string | undefined;
  liveAnnouncement?: string | undefined;
  desktopSticky?: boolean | undefined;
  className?: string | undefined;
}

const NON_KEYBOARD_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'file',
  'radio',
  'reset',
  'submit',
]);

function isSoftKeyboardActive(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerHeight < 520) return true;
  if (window.visualViewport && window.visualViewport.height < window.innerHeight * 0.78)
    return true;
  const active = document.activeElement;
  if (!active || window.innerWidth >= 640) return false;
  if (active.tagName === 'TEXTAREA') return true;
  return (
    active.tagName === 'INPUT' && !NON_KEYBOARD_INPUT_TYPES.has((active as HTMLInputElement).type)
  );
}

/**
 * Shared responsive transactional action bar: sticky safe-area footer on mobile, inline on desktop.
 * Automatically unsticks when a mobile soft keyboard or text input is active so focused fields stay visible.
 */
export function StickyActionFooter({
  children,
  header,
  summary,
  liveAnnouncement,
  desktopSticky = false,
  className = '',
}: StickyActionFooterProps) {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const sync = () => setKeyboardOpen(isSoftKeyboardActive());
    sync();
    window.addEventListener('resize', sync);
    document.addEventListener('focusin', sync);
    document.addEventListener('focusout', sync);
    window.visualViewport?.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      document.removeEventListener('focusin', sync);
      document.removeEventListener('focusout', sync);
      window.visualViewport?.removeEventListener('resize', sync);
    };
  }, []);

  const desktopClasses = desktopSticky
    ? 'lg:sticky lg:bottom-0 lg:z-[var(--z-sticky-footer)] lg:-mx-5 lg:-mb-5 lg:rounded-b-[var(--radius-lg)] lg:border-t lg:border-[var(--color-border-subtle)] lg:bg-[var(--color-surface)]/95 lg:px-5 lg:py-3 lg:backdrop-blur-sm'
    : '';
  const stickyClasses = keyboardOpen
    ? `static border-t border-[var(--color-border-subtle)] pt-3 ${desktopClasses}`
    : `sticky bottom-0 z-[var(--z-sticky-footer)] -mx-5 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)]/95 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] backdrop-blur-sm sm:static sm:mx-0 sm:border-t-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none ${desktopClasses}`;

  return (
    <div
      data-sticky-footer="true"
      data-keyboard-open={keyboardOpen ? 'true' : 'false'}
      className={`flex flex-col gap-2 ${stickyClasses} ${className}`}
    >
      {header}
      {summary && !header && (
        <p className="text-xs text-[var(--color-text-secondary)] sm:hidden">{summary}</p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>
      {liveAnnouncement && (
        <span className="sr-only" role="status" aria-live="polite">
          {liveAnnouncement}
        </span>
      )}
    </div>
  );
}
