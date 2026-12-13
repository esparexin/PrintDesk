import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    'border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]',
  accent:
    'border-[var(--color-accent-light)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]',
  info: 'border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text-primary)]',
  success:
    'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]',
  warning:
    'border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
  danger:
    'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--color-text-secondary)]',
  accent: 'bg-[var(--color-accent)]',
  info: 'bg-[var(--color-text-primary)]',
  success: 'bg-[var(--color-success)]',
  warning: 'bg-[var(--color-warning)]',
  danger: 'bg-[var(--color-danger)]',
};

export interface StatusBadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * Compact semantic status badge reusing Studio Paper border and semantic status tokens.
 */
export function StatusBadge({
  tone = 'neutral',
  dot = false,
  className = '',
  children,
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium leading-tight ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && (
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`} />
      )}
      {children}
    </span>
  );
}
