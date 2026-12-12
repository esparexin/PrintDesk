import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../../lib/branding';
import { BrandAttributionFooter } from './BrandAttributionFooter';
import { Button } from './Button';

export interface AppShellProps {
  title?: string;
  userEmail?: string | null;
  onLogout?: () => void;
  footerVariant?: 'customer' | 'workspace';
  children?: ReactNode;
}

/**
 * Shared Studio workspace shell preserving 44px touch targets and unified branding footer.
 */
export function AppShell({
  title = 'PrintDesk',
  userEmail,
  onLogout,
  footerVariant = 'workspace',
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)]">
      <header className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] px-1"
          >
            <Image
              src={BRANDING_ASSETS.headerSvg}
              alt={title}
              width={BRANDING_METRICS.header.width}
              height={BRANDING_METRICS.header.height}
              unoptimized
              priority
              className="h-8 w-auto"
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
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      <BrandAttributionFooter variant={footerVariant} />
    </div>
  );
}
