import type { ReactNode } from 'react';
import type { BreadcrumbItem } from '../../lib/seo/jsonLd';
import { FinalCtaSection } from './FinalCtaSection';
import { JsonLdScript } from './JsonLdScript';
import { MarketingShell } from './MarketingShell';
import { PageBreadcrumbs } from './PageBreadcrumbs';

export interface PublicPageLayoutProps {
  breadcrumbs: readonly BreadcrumbItem[];
  heading: string;
  intro: string;
  jsonLd: Record<string, unknown> | readonly Record<string, unknown>[];
  containerWidth?: 'default' | 'narrow';
  children: ReactNode;
}

/**
 * Shared public informational page layout centralizing breadcrumbs, JSON-LD, header, and closing CTA.
 */
export function PublicPageLayout({
  breadcrumbs,
  heading,
  intro,
  jsonLd,
  containerWidth = 'default',
  children,
}: PublicPageLayoutProps) {
  const widthClass = containerWidth === 'narrow' ? 'max-w-4xl gap-10' : 'max-w-6xl gap-12';

  return (
    <MarketingShell>
      <JsonLdScript data={jsonLd} />
      <div className={`mx-auto flex w-full flex-col px-4 py-10 sm:px-6 sm:py-14 ${widthClass}`}>
        <header className="max-w-3xl">
          <PageBreadcrumbs items={breadcrumbs} />
          <h1 className="text-3xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-4xl">
            {heading}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
            {intro}
          </p>
        </header>

        {children}

        <FinalCtaSection />
      </div>
    </MarketingShell>
  );
}
