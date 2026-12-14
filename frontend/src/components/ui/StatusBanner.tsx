import type { ReactNode } from 'react';

type BannerTone = 'info' | 'success' | 'warning' | 'error';

export interface StatusBannerProps {
  tone: BannerTone;
  message: string;
  action?: ReactNode | undefined;
}

const TONE_CLASSES: Record<BannerTone, string> = {
  info: 'border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]',
  success:
    'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]',
  warning:
    'border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
  error:
    'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
};

/**
 * Accessible inline notification banner with explicit ARIA live roles, tokenized contrast, and optional action.
 */
export function StatusBanner({ tone, message, action }: StatusBannerProps) {
  const role = tone === 'error' ? 'alert' : 'status';
  return (
    <div
      role={role}
      className={`flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border px-4 py-3 text-sm ${TONE_CLASSES[tone]}`}
    >
      <span className="min-w-0 flex-1">{message}</span>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
