import Image from 'next/image';
import Link from 'next/link';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../../lib/branding';
import { SITE_CONFIG } from '../../lib/seo/config';
import { FOOTER_COLUMNS } from '../../lib/site/navigation';
import { BrandAttributionFooter } from '../ui/BrandAttributionFooter';

/**
 * Centralized responsive public website footer omitting unpublished Contact/Legal links.
 */
export function MarketingFooter() {
  return (
    <footer className="border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 px-4 py-7 sm:px-6 sm:py-8 md:grid-cols-12">
        <div className="flex flex-col gap-2 md:col-span-4">
          <Image
            src={BRANDING_ASSETS.logoSvg}
            alt={BRANDING_METRICS.logo.alt}
            width={BRANDING_METRICS.logo.width}
            height={BRANDING_METRICS.logo.height}
            unoptimized
            loading="lazy"
            className="h-9 w-auto self-start"
          />
          <p className="max-w-xs text-sm leading-snug text-[var(--color-text-secondary)]">
            {SITE_CONFIG.category} for print shops, photocopy centers, and photo studios.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 md:col-span-8">
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading} className="flex flex-col">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-primary)]">
                {col.heading}
              </h2>
              <ul className="mt-1 flex flex-col">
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
      </div>

      <BrandAttributionFooter variant="marketing" asBar />
    </footer>
  );
}
