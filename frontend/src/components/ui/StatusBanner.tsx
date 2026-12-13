type BannerTone = 'info' | 'success' | 'warning' | 'error';

export interface StatusBannerProps {
  tone: BannerTone;
  message: string;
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
 * Accessible inline notification banner with explicit ARIA live roles and tokenized contrast.
 */
export function StatusBanner({ tone, message }: StatusBannerProps) {
  const role = tone === 'error' ? 'alert' : 'status';
  return (
    <div
      role={role}
      className={`rounded-[var(--radius-md)] border px-4 py-3 text-sm ${TONE_CLASSES[tone]}`}
    >
      {message}
    </div>
  );
}
