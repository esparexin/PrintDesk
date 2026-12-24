/**
 * Shared compact vector graphics reused across marketing hero and workspace previews.
 */
export function PassportSheetGraphic({ className = 'h-12 w-16 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 52" className={className} aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="60"
        height="48"
        rx="2"
        fill="none"
        stroke="var(--color-border-strong)"
        strokeDasharray="3 2"
      />
      <path
        d="M8 7h18v16H8zm22 0h18v16H30zM8 27h18v16H8zm22 0h18v16H30z"
        fill="var(--color-accent-subtle)"
        stroke="var(--color-accent)"
      />
    </svg>
  );
}
