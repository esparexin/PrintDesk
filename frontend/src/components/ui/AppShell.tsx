import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../../lib/branding';
import { BrandAttributionFooter } from './BrandAttributionFooter';
import { ProfileMenu } from './ProfileMenu';

export interface AppShellProps {
  title?: string;
  userEmail?: string | null;
  onOpenAccount?: () => void;
  onLogout?: () => void;
  footerVariant?: 'customer' | 'workspace';
  contentWidth?: 'standard' | 'wide';
  children?: ReactNode;
}

/**
 * Shared Studio workspace shell preserving single-row mobile header, 44px touch targets, and footer attribution.
 */
export function AppShell({
  title = 'PrintDesk',
  userEmail,
  onOpenAccount,
  onLogout,
  footerVariant = 'workspace',
  contentWidth = 'standard',
  children,
}: AppShellProps) {
  const maxWidthClass = contentWidth === 'wide' ? 'max-w-7xl' : 'max-w-6xl';
  const mainPaddingClass =
    contentWidth === 'wide' ? 'px-3 py-2.5 sm:px-6 sm:py-4' : 'px-4 py-6 sm:px-6 sm:py-8';

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)]">
      <header className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] print:hidden">
        <div
          className={`mx-auto flex w-full ${maxWidthClass} items-center justify-between gap-2 px-3 py-1 sm:px-6`}
        >
          <Link
            href="/"
            className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-md)] px-1"
          >
            <Image
              src={BRANDING_ASSETS.headerSvg}
              alt={title}
              width={BRANDING_METRICS.header.width}
              height={BRANDING_METRICS.header.height}
              unoptimized
              priority
              className="h-7 w-auto sm:h-8"
            />
          </Link>

          {userEmail && (
            <ProfileMenu userEmail={userEmail} onOpenAccount={onOpenAccount} onLogout={onLogout} />
          )}
        </div>
      </header>
      <main className={`mx-auto w-full ${maxWidthClass} flex-1 ${mainPaddingClass}`}>
        {children}
      </main>
      <BrandAttributionFooter variant={footerVariant} contentWidth={contentWidth} />
    </div>
  );
}
