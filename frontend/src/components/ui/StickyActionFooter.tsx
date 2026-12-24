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

function isSoftKeyboardActive(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerHeight < 480) return true;
  return Boolean(window.visualViewport && window.visualViewport.height < window.innerHeight * 0.78);
}

/**
 * Tracks whether a mobile soft keyboard is reducing the visual viewport height.
 */
export function useSoftKeyboardOpen(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const sync = () => setKeyboardOpen(isSoftKeyboardActive());
    sync();
    window.addEventListener('resize', sync);
    window.visualViewport?.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.visualViewport?.removeEventListener('resize', sync);
    };
  }, []);

  return keyboardOpen;
}

/**
 * Shared responsive transactional action bar: sticky safe-area footer on mobile, inline on desktop.
 * Automatically unsticks only when the viewport shrinks for a soft keyboard so CTA visibility persists across focus changes.
 */
export function StickyActionFooter({
  children,
  header,
  summary,
  liveAnnouncement,
  desktopSticky = false,
  className = '',
}: StickyActionFooterProps) {
  const keyboardOpen = useSoftKeyboardOpen();

  const desktopClasses = desktopSticky
    ? 'lg:sticky lg:bottom-0 lg:z-[var(--z-sticky-footer)] lg:-mx-5 lg:-mb-5 lg:rounded-b-[var(--radius-lg)] lg:border-t lg:border-[var(--color-border-subtle)] lg:bg-[var(--color-surface)]/95 lg:px-5 lg:py-3 lg:backdrop-blur-sm'
    : '';
  const stickyClasses = keyboardOpen
    ? `static -mx-5 -mb-5 rounded-b-[var(--radius-lg)] border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-5 pt-3 pb-4 sm:mx-0 sm:mb-0 sm:rounded-none sm:bg-transparent sm:px-0 sm:pb-0 ${desktopClasses}`
    : `sticky bottom-0 z-[var(--z-sticky-footer)] -mx-5 -mb-5 rounded-b-[var(--radius-lg)] border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)]/95 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] backdrop-blur-sm sm:static sm:mx-0 sm:mb-0 sm:rounded-none sm:border-t-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none ${desktopClasses}`;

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
