import Image from 'next/image';
import Link from 'next/link';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../../lib/branding';
import { SITE_CONFIG } from '../../lib/seo/config';
import { FOOTER_COLUMNS } from '../../lib/site/navigation';

/**
 * Centralized responsive public website footer omitting unpublished Contact/Legal links.
 */
export function MarketingFooter() {
  return (
    <footer className="border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 md:grid-cols-4">
        <div className="flex flex-col gap-3">
          <Image
            src={BRANDING_ASSETS.logoSvg}
            alt={BRANDING_METRICS.logo.alt}
            width={BRANDING_METRICS.logo.width}
            height={BRANDING_METRICS.logo.height}
            unoptimized
            loading="lazy"
            className="h-10 w-auto self-start"
          />
          <p className="text-sm text-[var(--color-text-secondary)]">
            {SITE_CONFIG.category} for print shops, photocopy centers, and photo studios.
          </p>
        </div>

        {FOOTER_COLUMNS.map((col) => (
          <div key={col.heading} className="flex flex-col gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-primary)]">
              {col.heading}
            </h2>
            <ul className="flex flex-col gap-1">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-11 items-center text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-accent)]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-[var(--color-border-subtle)] bg-[var(--color-canvas)]">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[var(--color-text-secondary)] sm:px-6">
          <span>PrintDesk — {SITE_CONFIG.tagline}</span>
          <span>Browser-based printing software</span>
        </div>
      </div>
    </footer>
  );
}
