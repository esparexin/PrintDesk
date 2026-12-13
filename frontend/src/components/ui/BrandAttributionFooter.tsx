import { BRANDING_ATTRIBUTION, type BrandFooterVariant } from '../../lib/branding';
import { SITE_CONFIG } from '../../lib/seo/config';

export interface BrandAttributionFooterProps {
  variant: BrandFooterVariant;
  asBar?: boolean | undefined;
  contentWidth?: 'standard' | 'wide' | undefined;
}

const CONTAINER_PADDING: Record<BrandFooterVariant, string> = {
  marketing: 'px-4 py-3 sm:px-6',
  customer: 'px-4 py-2 sm:px-6',
  workspace: 'px-4 py-1.5 sm:px-6',
};

/**
 * Single authoritative attribution strip rendered across marketing, customer, and workspace UIs.
 * Never embeds telemetry, extra requests, sticky overlays, or private Referer URL leakage.
 */
export function BrandAttributionFooter({
  variant,
  asBar = false,
  contentWidth = 'standard',
}: BrandAttributionFooterProps) {
  const Wrapper = asBar ? 'div' : 'footer';
  const maxWidthClass = contentWidth === 'wide' ? 'max-w-7xl' : 'max-w-6xl';

  return (
    <Wrapper className="border-t border-[var(--color-border-subtle)] bg-[var(--color-canvas)] print:hidden">
      <div
        data-brand-footer={variant}
        className={`mx-auto flex w-full ${maxWidthClass} flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-xs text-[var(--color-text-secondary)] sm:justify-between ${CONTAINER_PADDING[variant]}`}
      >
        <span>
          {BRANDING_ATTRIBUTION.productName}
          {variant === 'marketing' && (
            <span className="hidden sm:inline"> — {SITE_CONFIG.tagline}</span>
          )}
        </span>
        <span aria-hidden="true" className="sm:hidden">
          ·
        </span>
        <span>
          {BRANDING_ATTRIBUTION.poweredByPrefix}{' '}
          <a
            href={BRANDING_ATTRIBUTION.publisherUrl}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            className="inline-flex min-h-8 items-center font-medium text-[var(--color-text-primary)] underline decoration-[var(--color-border-strong)] underline-offset-2 transition-colors hover:text-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            {BRANDING_ATTRIBUTION.publisherName}
          </a>
        </span>
      </div>
    </Wrapper>
  );
}
