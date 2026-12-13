'use client';

import { formatLocalDateTime } from '../../lib/orderFormatting';
import { Button } from '../ui/Button';

export const DOWNLOAD_CONSENT_LABEL =
  'Allow the shop owner and authorized staff to download my files.';
export const DOWNLOAD_CONSENT_HELP_TEXT =
  'Enable this option for online application filling, registrations or other services requiring downloaded documents.';
export const DOWNLOAD_CONSENT_RETENTION_NOTICE =
  "Downloaded copies may remain on the shop's device even after your files expire in PrintDesk.";

export interface DownloadConsentControlProps {
  mode: 'checkbox' | 'tracking';
  authorized: boolean;
  disabled?: boolean;
  updatedAt?: string | null;
  expired?: boolean;
  errorMessage?: string | null;
  onChange: (nextAuthorized: boolean) => void;
}

/**
 * Shared accessible customer file-download consent control used on upload and tracking pages.
 */
export function DownloadConsentControl({
  mode,
  authorized,
  disabled = false,
  updatedAt = null,
  expired = false,
  errorMessage = null,
  onChange,
}: DownloadConsentControlProps) {
  if (mode === 'checkbox') {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3">
        <label
          htmlFor="download-authorized"
          className="flex min-h-11 cursor-pointer items-start gap-3 text-sm"
        >
          <input
            id="download-authorized"
            name="downloadAuthorized"
            type="checkbox"
            checked={authorized}
            disabled={disabled}
            aria-describedby="download-consent-help download-consent-retention"
            onChange={(e) => onChange(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          />
          <span className="font-medium text-[var(--color-text-primary)]">
            {DOWNLOAD_CONSENT_LABEL}
          </span>
        </label>
        <p
          id="download-consent-help"
          className="mt-1 pl-8 text-xs text-[var(--color-text-secondary)]"
        >
          {DOWNLOAD_CONSENT_HELP_TEXT}
        </p>
        <p
          id="download-consent-retention"
          className="mt-1 pl-8 text-xs text-[var(--color-text-secondary)]"
        >
          {DOWNLOAD_CONSENT_RETENTION_NOTICE}
        </p>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="tracking-download-consent-heading"
      className="flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3.5 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="tracking-download-consent-heading"
          className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]"
        >
          File download permission
        </h2>
        <span
          className={`text-xs font-medium ${authorized ? 'text-[var(--color-success)]' : 'text-[var(--color-text-secondary)]'}`}
        >
          {authorized ? 'Download permission active' : 'Preview and print only'}
        </span>
      </div>
      <p className="font-medium text-[var(--color-text-primary)]">{DOWNLOAD_CONSENT_LABEL}</p>
      <p className="text-xs text-[var(--color-text-secondary)]">{DOWNLOAD_CONSENT_HELP_TEXT}</p>
      <p className="text-xs text-[var(--color-text-secondary)]">
        {DOWNLOAD_CONSENT_RETENTION_NOTICE}
      </p>
      {updatedAt && (
        <p className="text-xs text-[var(--color-text-secondary)]">
          Permission updated {formatLocalDateTime(updatedAt)}
        </p>
      )}
      {errorMessage && (
        <p className="text-xs font-medium text-[var(--color-danger)]">{errorMessage}</p>
      )}
      {!expired && (
        <div className="pt-1">
          <Button
            type="button"
            variant="secondary"
            disabled={disabled}
            onClick={() => onChange(!authorized)}
          >
            {disabled
              ? 'Saving permission…'
              : authorized
                ? 'Revoke download permission'
                : 'Allow file downloads'}
          </Button>
        </div>
      )}
    </section>
  );
}
