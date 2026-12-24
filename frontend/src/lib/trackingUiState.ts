import { isAssetReadyForAccess, type AssetScanStatus } from '@printdesk/contracts';
import { formatLocalDateTime } from './orderFormatting';

/** Formats concise retention/scan banner copy for the customer tracking page. */
export function describeTrackingStatusBanner(
  expiresAtIso: string,
  countdown: string,
  isExpired: boolean,
  hasPendingScan: boolean,
): string {
  const formatted = formatLocalDateTime(expiresAtIso);
  if (isExpired) return `Files expired on ${formatted} and are removed automatically.`;
  if (hasPendingScan) {
    return `Request received. Files are queued for security verification and auto-delete in ${countdown} (${formatted}).`;
  }
  return `Files auto-delete in ${countdown} (${formatted}).`;
}

export function getTrackingFileToneClass(scanStatus: AssetScanStatus): string | undefined {
  if (scanStatus === 'INFECTED' || scanStatus === 'FAILED') {
    return 'font-medium text-[var(--color-danger)]';
  }
  return isAssetReadyForAccess(scanStatus) ? 'text-[var(--color-success)]' : undefined;
}

export function getTrackingStepClassName(done: boolean, current: boolean): string {
  if (current) {
    return 'border-[var(--color-accent)] bg-[var(--color-accent-subtle)] font-semibold text-[var(--color-accent)]';
  }
  if (done) {
    return 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] font-medium text-[var(--color-success)]';
  }
  return 'border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]';
}
