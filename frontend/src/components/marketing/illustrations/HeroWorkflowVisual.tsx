import type { ReactNode } from 'react';

interface HeroStepItem {
  title: string;
  subtitle: string;
  shapes: ReactNode;
}

const HERO_STEPS: readonly HeroStepItem[] = [
  {
    title: '1. Scan QR',
    subtitle: 'Send PDF or photos from phone',
    shapes: (
      <>
        <rect x="14" y="14" width="14" height="14" rx="2" fill="var(--color-accent)" />
        <rect x="36" y="14" width="14" height="14" rx="2" fill="var(--color-accent)" />
        <rect x="14" y="36" width="14" height="14" rx="2" fill="var(--color-accent)" />
        <rect x="36" y="36" width="14" height="14" rx="2" fill="var(--color-accent-light)" />
      </>
    ),
  },
  {
    title: '2. Shop Workspace',
    subtitle: 'PDF print & photo sheets',
    shapes: (
      <>
        <rect x="12" y="14" width="18" height="24" rx="3" fill="var(--color-accent)" />
        <rect
          x="34"
          y="14"
          width="18"
          height="16"
          rx="3"
          fill="var(--color-surface)"
          stroke="var(--color-accent)"
        />
        <rect x="34" y="34" width="18" height="16" rx="3" fill="var(--color-accent-light)" />
        <rect x="12" y="42" width="18" height="8" rx="2" fill="var(--color-surface-inverse)" />
      </>
    ),
  },
  {
    title: '3. Print & Cleanup',
    subtitle: 'Fast counter pickup & expiry',
    shapes: (
      <>
        <rect
          x="20"
          y="12"
          width="24"
          height="14"
          rx="2"
          fill="var(--color-surface)"
          stroke="var(--color-accent-light)"
        />
        <rect x="12" y="24" width="40" height="18" rx="4" fill="var(--color-surface-inverse)" />
        <circle cx="44" cy="33" r="2.5" fill="var(--color-accent-light)" />
        <rect
          x="18"
          y="38"
          width="28"
          height="14"
          rx="2"
          fill="var(--color-surface)"
          stroke="var(--color-border-strong)"
        />
      </>
    ),
  },
];

/**
 * Accessible responsive workflow visual with native readable HTML labels and tokenized vector icons.
 */
export function HeroWorkflowVisual() {
  return (
    <figure className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-canvas)] p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-3">
        {HERO_STEPS.map((step) => (
          <div key={step.title} className="flex items-center gap-3 sm:flex-col sm:text-center">
            <svg
              viewBox="0 0 64 64"
              width="64"
              height="64"
              aria-hidden="true"
              className="h-12 w-12 shrink-0 sm:h-14 sm:w-14"
            >
              <rect width="64" height="64" rx="12" fill="var(--color-accent-subtle)" />
              {step.shapes}
            </svg>
            <div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">{step.title}</p>
              <p className="text-xs text-[var(--color-text-secondary)]">{step.subtitle}</p>
            </div>
          </div>
        ))}
      </div>

      <figcaption className="mt-4 border-t border-[var(--color-border-subtle)] pt-3 text-center text-xs text-[var(--color-text-secondary)]">
        Permanent shop QR counter links, live request handling, native PDF printing, and passport
        photo sheet preparation in one workspace.
      </figcaption>
    </figure>
  );
}
