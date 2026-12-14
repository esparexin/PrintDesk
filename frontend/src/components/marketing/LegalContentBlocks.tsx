import type { PublicSiteLegalDto } from '@printdesk/contracts';
import { formatDisplayTimestamp } from '../../lib/formatting';
import type { PublicContactRow } from '../../lib/site/siteLegalFields';

/** Renders entity, jurisdiction, policy version, and update timestamp across public legal pages. */
export function LegalMetaHeader({ settings }: { settings: PublicSiteLegalDto }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-2.5 text-xs text-[var(--color-text-secondary)]">
      <span>
        {settings.entityName}
        {settings.jurisdiction ? ` · ${settings.jurisdiction}` : ''}
        {settings.policyVersion ? ` · Version ${settings.policyVersion}` : ''}
      </span>
      {settings.updatedAt && <span>Updated {formatDisplayTimestamp(settings.updatedAt)}</span>}
    </div>
  );
}

/** Renders published support or Grievance Officer metadata rows without fabricated defaults. */
export function LegalContactGrid({ rows }: { rows: PublicContactRow[] }) {
  return (
    <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
      {rows.map((row) => (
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
  );
}

/** Renders blank-line-delimited legal policy paragraphs consistently across public views. */
export function LegalParagraphList({ body }: { body: string | null }) {
  if (!body) return null;
  const paragraphs = body
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  return (
    <div className="flex flex-col gap-2.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
      {paragraphs.map((p, idx) => (
        <p key={idx} className="whitespace-pre-line">
          {p}
        </p>
      ))}
    </div>
  );
}
