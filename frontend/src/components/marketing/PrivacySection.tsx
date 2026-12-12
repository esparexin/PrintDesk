import type { PrivacyControlItem } from '../../lib/site/workflowData';

export interface PrivacySectionProps {
  controls: readonly PrivacyControlItem[];
}

/**
 * Presents PrintDesk privacy controls honestly without overstated guarantees.
 */
export function PrivacySection({ controls }: PrivacySectionProps) {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {controls.map((control) => (
        <div key={control.title} className="border-t border-[var(--color-border-subtle)] pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
              {control.title}
            </h3>
            <span className="shrink-0 text-xs font-medium text-[var(--color-text-secondary)]">
              {control.status}
            </span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {control.description}
          </p>
        </div>
      ))}
    </div>
  );
}
