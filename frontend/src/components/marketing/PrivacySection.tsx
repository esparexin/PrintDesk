import type { PrivacyControlItem } from '../../lib/site/workflowData';

export interface PrivacySectionProps {
  controls: readonly PrivacyControlItem[];
  compact?: boolean;
}

/**
 * Presents PrintDesk privacy controls honestly without overstated guarantees.
 */
export function PrivacySection({ controls, compact = false }: PrivacySectionProps) {
  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 ${compact ? 'gap-4' : 'gap-6'}`}>
      {controls.map((control) => (
        <div key={control.title} className="border-t border-[var(--color-border-subtle)] pt-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)] sm:text-base">
              {control.title}
            </h3>
            <span className="shrink-0 text-xs font-medium text-[var(--color-text-secondary)]">
              {control.status}
            </span>
          </div>
          <p className="mt-1 text-sm leading-snug text-[var(--color-text-secondary)]">
            {control.description}
          </p>
        </div>
      ))}
    </div>
  );
}
