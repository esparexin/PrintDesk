import type { ReactNode } from 'react';

export interface TransferProgressBarProps {
  label: string;
  valuePercent: number | null;
  detailText?: string | undefined;
  action?: ReactNode | undefined;
  onCancel?: (() => void) | undefined;
  compact?: boolean | undefined;
  className?: string | undefined;
}

/**
 * Accessible determinate or indeterminate transfer progress bar backed by real byte telemetry.
 */
export function TransferProgressBar({
  label,
  valuePercent,
  detailText,
  action,
  onCancel,
  compact = false,
  className = '',
}: TransferProgressBarProps) {
  const isDeterminate = valuePercent !== null;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {!compact && (
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
          <span className="font-medium text-[var(--color-text-primary)]">
            {detailText ?? label}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <span className="tabular-nums">
              {isDeterminate ? `${valuePercent}%` : 'Transferring…'}
            </span>
            {action}
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="cursor-pointer font-medium text-[var(--color-accent)] underline underline-offset-2"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
      <progress
        aria-label={label}
        className="pd-progress h-1.5 w-full"
        {...(isDeterminate ? { max: 100, value: valuePercent } : {})}
      />
    </div>
  );
}
