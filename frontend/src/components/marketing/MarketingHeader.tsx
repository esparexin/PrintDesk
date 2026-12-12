import Image from 'next/image';
import Link from 'next/link';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../../lib/branding';
import { PRIMARY_MARKETING_NAV } from '../../lib/site/navigation';
import { HeaderAuthActions } from './HeaderAuthActions';
import { MobileNavDrawer } from './MobileNavDrawer';

/**
 * Public marketing header keeping navigation centralized across desktop and mobile drawers.
 */
export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
        <Link
          href="/"
          aria-label="PrintDesk Home"
          className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-md)] px-1"
        >
          <Image
            src={BRANDING_ASSETS.markSvg}
            alt={BRANDING_METRICS.mark.alt}
            width={BRANDING_METRICS.mark.width}
            height={BRANDING_METRICS.mark.height}
            unoptimized
            priority
            className="h-8 w-8 sm:hidden"
          />
          <Image
            src={BRANDING_ASSETS.headerSvg}
            alt={BRANDING_METRICS.header.alt}
            width={BRANDING_METRICS.header.width}
            height={BRANDING_METRICS.header.height}
            unoptimized
            priority
            className="hidden h-8 w-auto sm:block"
          />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {PRIMARY_MARKETING_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] px-3 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden shrink-0 lg:block">
          <HeaderAuthActions />
        </div>

        <MobileNavDrawer />
      </div>
    </header>
  );
}
