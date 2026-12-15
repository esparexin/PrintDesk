'use client';

import type { PublicSiteLegalDto } from '@printdesk/contracts';
import { usePublicSiteLegal } from '../../hooks/useSiteLegal';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { buildGrievanceOfficerRows, buildPublicContactRows } from '../../lib/site/siteLegalFields';
import { LinkButton } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';

export interface HelpSupportViewProps {
  settings: PublicSiteLegalDto | null;
  loading: boolean;
  error: string | null;
}

const WORKFLOW_GUIDE_ITEMS: ReadonlyArray<{ title: string; summary: string }> = [
  {
    title: 'Customer upload flow',
    summary: 'Share your Shop QR Code link so customers submit files without signing in.',
  },
  {
    title: 'Printing and photo tools',
    summary:
      'Open any active request in Print Requests to preview PDFs, arrange layouts, or edit photos before printing.',
  },
  {
    title: 'Automatic 24-hour expiry',
    summary:
      'Customer files expire automatically on schedule; inspect expired requests under the Expired filter.',
  },
];

/** Presentational Help & Support view backed by published site-legal settings without fabricated defaults. */
export function HelpSupportView({ settings, loading, error }: HelpSupportViewProps) {
  const contactRows = settings?.published
    ? [...buildPublicContactRows(settings), ...buildGrievanceOfficerRows(settings)]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <Panel className="flex flex-col gap-1.5">
        <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
          Help &amp; Support
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Counter workflow guidance, published support contacts, and platform policies.
        </p>
      </Panel>

      <Panel className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Support contacts</h2>
        {loading ? <LoadingState message="Loading support details..." /> : null}
        {!loading && error ? <StatusBanner tone="error" message={error} /> : null}
        {!loading && !error && (!settings || !settings.published || contactRows.length === 0) ? (
          <EmptyState
            title="Support contact details not published yet"
            description="Platform support channels will appear here once published by an administrator."
          />
        ) : null}
        {!loading && !error && settings?.published && contactRows.length > 0 ? (
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            {contactRows.map((row) => (
              <div key={row.label} className="flex flex-col gap-0.5">
                <dt className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-secondary)]">
                  {row.label}
                </dt>
                <dd className="font-medium text-[var(--color-text-primary)]">
                  {row.href ? (
                    <a
                      href={row.href}
                      className="text-[var(--color-accent)] underline underline-offset-2"
                    >
                      {row.value}
                    </a>
                  ) : (
                    row.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Panel>

      <Panel className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Counter workflow basics
        </h2>
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          {WORKFLOW_GUIDE_ITEMS.map((item) => (
            <div
              key={item.title}
              className="flex flex-col gap-1 rounded-md border border-[var(--color-border-subtle)] p-3"
            >
              <dt className="font-medium text-[var(--color-text-primary)]">{item.title}</dt>
              <dd className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {item.summary}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2 pt-1">
          <LinkButton href={PUBLIC_ROUTE_REGISTRY.legal.path} variant="secondary" size="sm">
            Legal Centre
          </LinkButton>
          <LinkButton href={PUBLIC_ROUTE_REGISTRY.contact.path} variant="secondary" size="sm">
            Contact Page
          </LinkButton>
          <LinkButton href={PUBLIC_ROUTE_REGISTRY.faq.path} variant="secondary" size="sm">
            FAQs
          </LinkButton>
          <LinkButton href={PUBLIC_ROUTE_REGISTRY.privacy.path} variant="secondary" size="sm">
            Privacy Policy
          </LinkButton>
          <LinkButton href={PUBLIC_ROUTE_REGISTRY.terms.path} variant="secondary" size="sm">
            Terms &amp; Conditions
          </LinkButton>
        </div>
      </Panel>
    </div>
  );
}

/** Operator workspace Help & Support section consuming centralized public support contracts. */
export function HelpSupportSection() {
  const { settings, loading, error } = usePublicSiteLegal();
  return <HelpSupportView settings={settings} loading={loading} error={error} />;
}
