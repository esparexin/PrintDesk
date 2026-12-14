import type { OwnerSubscriptionStatus } from '@printdesk/contracts';
import type { BadgeTone } from '../components/ui/StatusBadge';

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Formats integer minor-unit INR amounts (e.g. paise) into localized display currency. */
export function formatInrFromMinor(minorUnits: number | null): string {
  if (minorUnits === null) return 'Free Trial';
  return INR_FORMATTER.format(minorUnits / 100);
}

/** Formats an ISO timestamp for display, returning an em dash when absent or invalid. */
export function formatDisplayTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? '—' : DATE_FORMATTER.format(parsed);
}

/** Maps an owner subscription status to its semantic status badge tone. */
export function getSubscriptionTone(status: OwnerSubscriptionStatus): BadgeTone {
  if (status === 'ACTIVE') return 'success';
  if (status === 'TRIAL') return 'info';
  return 'danger';
}
