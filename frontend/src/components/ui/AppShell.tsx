import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../../lib/branding';
import { BrandAttributionFooter } from './BrandAttributionFooter';
import { NetworkStatusBanner } from './NetworkStatusBanner';
import { ProfileMenu } from './ProfileMenu';

export interface AppShellProps {
  title?: string;
  storefrontShopName?: string | undefined;
  userEmail?: string | null;
  headerActions?: ReactNode;
  onOpenAccount?: () => void;
  onOpenHelp?: () => void;
  onLogout?: () => void;
  footerVariant?: 'customer' | 'workspace';
  contentWidth?: 'standard' | 'wide';
  children?: ReactNode;
}

export function StorefrontBrandTitle({
  shopName,
  headingId,
}: {
  shopName: string;
  headingId?: string | undefined;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Image
        src={BRANDING_ASSETS.markSvg}
        alt={BRANDING_METRICS.mark.alt}
        width={BRANDING_METRICS.mark.width}
        height={BRANDING_METRICS.mark.height}
        unoptimized
        priority
        className="h-7 w-7 shrink-0"
      />
      {headingId ? (
        <h1
          id={headingId}
          className="truncate text-base font-semibold tracking-tight text-[var(--color-text-primary)]"
        >
          {shopName}
        </h1>
      ) : (
        <span className="truncate text-base font-semibold tracking-tight text-[var(--color-text-primary)]">
          {shopName}
        </span>
      )}
    </div>
  );
}

/**
 * Shared Studio workspace shell preserving single-row responsive header, 44px touch targets, and footer attribution.
 */
export function AppShell({
  title = 'PrintDesk',
  storefrontShopName,
  userEmail,
  headerActions,
  onOpenAccount,
  onOpenHelp,
  onLogout,
  footerVariant = 'workspace',
  contentWidth = 'standard',
  children,
}: AppShellProps) {
  const maxWidthClass = contentWidth === 'wide' ? 'max-w-7xl' : 'max-w-6xl';
  const mainPaddingClass =
    contentWidth === 'wide' ? 'px-3 py-2 sm:px-5 sm:py-3' : 'px-3 py-3 sm:px-6 sm:py-6';

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-canvas)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] print:hidden">
        <div
          className={`mx-auto flex w-full ${maxWidthClass} items-center justify-between gap-2 px-3 py-1 sm:px-5`}
        >
          {storefrontShopName ? (
            <div className="flex min-h-11 min-w-0 items-center px-1">
              <StorefrontBrandTitle shopName={storefrontShopName} />
            </div>
          ) : (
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
                className="h-6 w-auto sm:h-7"
              />
            </Link>
          )}

          <div className="flex min-w-0 items-center gap-2">
            {headerActions}
            {userEmail && (
              <ProfileMenu
                userEmail={userEmail}
                onOpenAccount={onOpenAccount}
                onOpenHelp={onOpenHelp}
                onLogout={onLogout}
              />
            )}
          </div>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className={`mx-auto w-full ${maxWidthClass} flex-1 ${mainPaddingClass} focus:outline-none`}
      >
        <NetworkStatusBanner />
        {children}
      </main>
      <BrandAttributionFooter variant={footerVariant} contentWidth={contentWidth} />
    </div>
  );
}
