'use client';

import { usePublicSiteLegal } from '../../hooks/useSiteLegal';
import { formatAdminTimestamp } from '../../lib/adminFormatting';
import { EmptyState } from '../ui/EmptyState';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';

export interface PublicSiteLegalViewProps {
  kind: 'contact' | 'privacy' | 'terms';
}

function renderParagraphs(body: string | null) {
  if (!body) return null;
  const paragraphs = body
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed text-[var(--color-text-secondary)]">
      {paragraphs.map((p, idx) => (
        <p key={idx} className="whitespace-pre-line">
          {p}
        </p>
      ))}
    </div>
  );
}

/** Renders administrator-published Contact, Privacy Policy, or Terms & Conditions without fabricated defaults. */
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
          : 'Terms & Conditions';
    return (
      <EmptyState
        title={`${label} not published yet`}
        description="A platform administrator can configure and publish these details from the Super Admin Console."
      />
    );
  }

  if (kind === 'contact') {
    const rows: Array<[string, string | null, boolean?]> = [
      ['Support email', settings.supportEmail, true],
      ['Phone', settings.supportPhone],
      ['Support hours', settings.supportHours],
      ['Business location', settings.businessAddress],
      ['Operator / Entity', settings.entityName],
      ['Jurisdiction', settings.jurisdiction],
    ];
    return (
      <Panel>
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          {rows
            .filter(([, val]) => Boolean(val))
            .map(([label, val, isEmail]) => (
              <div key={label} className="flex flex-col gap-1">
                <dt className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-secondary)]">
                  {label}
                </dt>
                <dd className="font-medium text-[var(--color-text-primary)]">
                  {isEmail ? (
                    <a
                      href={`mailto:${val}`}
                      className="text-[var(--color-accent)] underline underline-offset-2"
                    >
                      {val}
                    </a>
                  ) : (
                    val
                  )}
                </dd>
              </div>
            ))}
        </dl>
      </Panel>
    );
  }

  const body = kind === 'privacy' ? settings.privacyPolicyBody : settings.termsBody;
  return (
    <Panel>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-3 text-xs text-[var(--color-text-secondary)]">
          <span>
            {settings.entityName}
            {settings.jurisdiction ? ` · ${settings.jurisdiction}` : ''}
          </span>
          {settings.updatedAt && <span>Updated {formatAdminTimestamp(settings.updatedAt)}</span>}
        </div>
        {kind === 'terms' && (settings.gstNote || settings.refundPolicy) && (
          <div className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3 text-xs text-[var(--color-text-secondary)]">
            {settings.gstNote && <p>{settings.gstNote}</p>}
            {settings.refundPolicy && <p>{settings.refundPolicy}</p>}
          </div>
        )}
        {renderParagraphs(body)}
      </div>
    </Panel>
  );
}
