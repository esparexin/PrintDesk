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
        <rect x="14" y="14" width="14" height="14" rx="2" fill="#1F4FE0" />
        <rect x="36" y="14" width="14" height="14" rx="2" fill="#1F4FE0" />
        <rect x="14" y="36" width="14" height="14" rx="2" fill="#1F4FE0" />
        <rect x="36" y="36" width="14" height="14" rx="2" fill="#A9BDF8" />
      </>
    ),
  },
  {
    title: '2. Shop Workspace',
    subtitle: 'PDF print & photo sheets',
    shapes: (
      <>
        <rect x="12" y="14" width="18" height="24" rx="3" fill="#1F4FE0" />
        <rect x="34" y="14" width="18" height="16" rx="3" fill="#FFFFFF" stroke="#1F4FE0" />
        <rect x="34" y="34" width="18" height="16" rx="3" fill="#A9BDF8" />
        <rect x="12" y="42" width="18" height="8" rx="2" fill="#101828" />
      </>
    ),
  },
  {
    title: '3. Print & Cleanup',
    subtitle: 'Fast counter pickup & expiry',
    shapes: (
      <>
        <rect x="20" y="12" width="24" height="14" rx="2" fill="#FFFFFF" stroke="#A9BDF8" />
        <rect x="12" y="24" width="40" height="18" rx="4" fill="#101828" />
        <circle cx="44" cy="33" r="2.5" fill="#A9BDF8" />
        <rect x="18" y="38" width="28" height="14" rx="2" fill="#FFFFFF" stroke="#D0D5DD" />
      </>
    ),
  },
];

/**
 * Accessible responsive workflow visual with native readable HTML labels and clean vector icons.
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
              <rect width="64" height="64" rx="12" fill="#EEF2FF" />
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
        Conceptual preview: shop QR onboarding is built; sharing, PDF printing, and photo sheet
        editing are upcoming.
      </figcaption>
    </figure>
  );
}
