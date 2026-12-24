import Image from 'next/image';
import Link from 'next/link';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../../lib/branding';
import { AUTH_NAV_ROUTES, FOOTER_COLUMNS } from '../../lib/site/navigation';
import { BrandAttributionFooter } from '../ui/BrandAttributionFooter';

const FOOTER_NAV_LINKS = FOOTER_COLUMNS.flatMap((col) => col.links).filter(
  (link) => link.href !== AUTH_NAV_ROUTES.login && link.href !== AUTH_NAV_ROUTES.register,
);

/**
 * Low-height responsive public website footer with compact navigation, auth links, and attribution.
 */
export function MarketingFooter() {
  return (
    <footer className="border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <Link href="/" aria-label="PrintDesk Home" className="inline-flex shrink-0 items-center">
          <Image
            src={BRANDING_ASSETS.logoSvg}
            alt={BRANDING_METRICS.logo.alt}
            width={BRANDING_METRICS.logo.width}
            height={BRANDING_METRICS.logo.height}
            unoptimized
            className="h-7 w-auto"
          />
        </Link>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-secondary)]"
        >
          {FOOTER_NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-9 items-center hover:text-[var(--color-accent)]"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-3 text-xs font-semibold">
          <Link
            href={AUTH_NAV_ROUTES.login}
            className="inline-flex min-h-9 items-center text-[var(--color-text-primary)] hover:text-[var(--color-accent)]"
          >
            Login
          </Link>
          <span aria-hidden="true" className="text-[var(--color-border-strong)]">
            ·
          </span>
          <Link
            href={AUTH_NAV_ROUTES.register}
            className="inline-flex min-h-9 items-center text-[var(--color-accent)] hover:underline"
          >
            Register Free →
          </Link>
        </div>
      </div>

      <BrandAttributionFooter variant="marketing" asBar />
    </footer>
  );
}
