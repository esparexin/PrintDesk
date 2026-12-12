type BannerTone = 'info' | 'success' | 'error';

export interface StatusBannerProps {
  tone: BannerTone;
  message: string;
}

const TONE_CLASSES: Record<BannerTone, string> = {
  info: 'border-[var(--color-border-subtle)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]',
  success: 'border-green-300 bg-[var(--color-success-bg)] text-[var(--color-success)]',
  error: 'border-red-300 bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
};

/**
 * Accessible inline notification banner with explicit ARIA live roles.
 */
export function StatusBanner({ tone, message }: StatusBannerProps) {
  const role = tone === 'error' ? 'alert' : 'status';
  return (
    <div role={role} className={`rounded-md border px-4 py-3 text-sm ${TONE_CLASSES[tone]}`}>
      {message}
    </div>
  );
}
