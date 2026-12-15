'use client';

import type { LegalDocumentRequirementDto } from '@printdesk/contracts';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { CheckboxField } from '../ui/CheckboxField';

export interface AgreementAcceptanceControlProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  error?: string | null;
  documents?: readonly LegalDocumentRequirementDto[];
  label: string;
  onChange: (checked: boolean) => void;
}

/** Shared unchecked-by-default clickwrap consent control linking cleanly to the Legal Centre. */
export function AgreementAcceptanceControl({
  id,
  checked,
  disabled = false,
  error = null,
  documents = [],
  label,
  onChange,
}: AgreementAcceptanceControlProps) {
  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3 text-xs">
      <CheckboxField
        id={id}
        name={id}
        label={label}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="items-start"
      />
      {documents.length > 0 && (
        <ul className="mt-1.5 space-y-1 pl-6 text-[var(--color-text-secondary)]">
          {documents.map((doc) => (
            <li key={doc.key}>
              <span className="font-medium text-[var(--color-text-primary)]">{doc.title}</span> (v
              {doc.version}): {doc.summary}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 pl-6 text-[var(--color-text-secondary)]">
        Read complete terms in the{' '}
        <a
          href={PUBLIC_ROUTE_REGISTRY.legal.path}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[var(--color-accent)] underline underline-offset-2"
        >
          PrintDesk Legal Centre
        </a>
        .
      </p>
      {error && (
        <p role="alert" className="mt-1.5 pl-6 font-medium text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
