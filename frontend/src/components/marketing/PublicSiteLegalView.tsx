'use client';

import Link from 'next/link';
import { usePublicSiteLegal } from '../../hooks/useSiteLegal';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { buildGrievanceOfficerRows, buildPublicContactRows } from '../../lib/site/siteLegalFields';
import { EmptyState } from '../ui/EmptyState';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { LegalCentreView } from './LegalCentreView';
import { LegalContactGrid, LegalMetaHeader, LegalParagraphList } from './LegalContentBlocks';

export interface PublicSiteLegalViewProps {
  kind: 'contact' | 'privacy' | 'terms' | 'legal';
}

/** Renders administrator-published Contact, Privacy Policy, Terms, or consolidated Legal Centre without fabricated defaults. */
export function PublicSiteLegalView({ kind }: PublicSiteLegalViewProps) {
  const { settings, loading, error } = usePublicSiteLegal();

  if (loading) return <LoadingState message="Loading published details..." />;
  if (error) return <StatusBanner tone="error" message={error} />;

  if (!settings || !settings.published) {
    const label =
      kind === 'contact'
        ? 'Support contact details'
        : kind === 'privacy'
          ? 'Privacy Policy'
          : kind === 'legal'
            ? 'Legal Centre'
            : 'Terms & Conditions';
    return (
      <EmptyState
        title={`${label} not published yet`}
        description="A platform administrator can configure and publish these details from the Super Admin Console."
      />
    );
  }

  if (kind === 'legal') return <LegalCentreView settings={settings} />;

  if (kind === 'contact') {
    const rows = [...buildPublicContactRows(settings), ...buildGrievanceOfficerRows(settings)];
    return (
      <Panel className="flex flex-col gap-4">
        <LegalContactGrid rows={rows} />
        <p className="border-t border-[var(--color-border-subtle)] pt-3 text-xs text-[var(--color-text-secondary)]">
          Full policies, SLAs, and Telugu summary:{' '}
          <Link
            href={PUBLIC_ROUTE_REGISTRY.legal.path}
            className="font-medium text-[var(--color-accent)] underline underline-offset-2"
          >
            Open Legal Centre
          </Link>
        </p>
      </Panel>
    );
  }

  const body = kind === 'privacy' ? settings.privacyPolicyBody : settings.termsBody;
  return (
    <Panel>
      <div className="flex flex-col gap-4">
        <LegalMetaHeader settings={settings} />
        {kind === 'terms' && (settings.gstNote || settings.refundPolicy) && (
          <div className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3 text-xs text-[var(--color-text-secondary)]">
            {settings.gstNote && <p>{settings.gstNote}</p>}
            {settings.refundPolicy && <p>{settings.refundPolicy}</p>}
          </div>
        )}
        <LegalParagraphList body={body} />
        <p className="border-t border-[var(--color-border-subtle)] pt-3 text-xs text-[var(--color-text-secondary)]">
          See customer file protection rules, shop confidentiality terms, Grievance Officer SLAs,
          and Telugu summary in the{' '}
          <Link
            href={PUBLIC_ROUTE_REGISTRY.legal.path}
            className="font-medium text-[var(--color-accent)] underline underline-offset-2"
          >
            Legal Centre
          </Link>
          .
        </p>
      </div>
    </Panel>
  );
}
