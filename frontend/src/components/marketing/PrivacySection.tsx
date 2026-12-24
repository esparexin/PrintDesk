import type { PrivacyControlItem } from '../../lib/site/workflowData';

export interface PrivacySectionProps {
  controls: readonly PrivacyControlItem[];
  compact?: boolean;
}

/**
 * Presents PrintDesk privacy controls cleanly without status-badge clutter or overstated guarantees.
 */
export function PrivacySection({ controls, compact = false }: PrivacySectionProps) {
  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 ${compact ? 'gap-5' : 'gap-6'}`}>
      {controls.map((control) => (
        <div key={control.title} className="border-t border-[var(--color-border-subtle)] pt-3.5">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)] sm:text-base">
            {control.title}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {control.description}
          </p>
        </div>
      ))}
    </div>
  );
}
