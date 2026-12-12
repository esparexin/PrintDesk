export interface LoadingStateProps {
  message: string;
}

/**
 * Lightweight accessible loading indicator aligned to Studio Paper surfaces.
 */
export function LoadingState({ message }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-5 py-4 text-sm text-[var(--color-text-secondary)]"
    >
      <span
        aria-hidden="true"
        className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--color-accent)] motion-safe:animate-pulse"
      />
      <span>{message}</span>
    </div>
  );
}
