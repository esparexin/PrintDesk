import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../../lib/branding';
import { Button } from './Button';

export interface AppShellProps {
  title?: string;
  brandVariant?: 'header' | 'mark';
  userEmail?: string | null;
  onLogout?: () => void;
  children?: ReactNode;
}

/**
 * Shared Studio Paper application shell ensuring 44px touch targets and official PrintDesk branding.
 */
export function AppShell({
  title = 'PrintDesk',
  brandVariant = 'header',
  userEmail,
  onLogout,
  children,
}: AppShellProps) {
  const isMark = brandVariant === 'mark';
  const metrics = isMark ? BRANDING_METRICS.mark : BRANDING_METRICS.header;
  const assetSrc = isMark ? BRANDING_ASSETS.markSvg : BRANDING_ASSETS.headerSvg;

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <header className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] px-1"
          >
            <Image
              src={assetSrc}
              alt={title}
              width={metrics.width}
              height={metrics.height}
              unoptimized
              priority
              className={isMark ? 'h-8 w-8' : 'h-8 w-auto'}
            />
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
