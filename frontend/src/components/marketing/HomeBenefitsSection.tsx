import type { BenefitGroup } from '../../lib/site/featuresData';

export interface HomeBenefitsSectionProps {
  groups: readonly BenefitGroup[];
}

/**
 * Presents practical role-based benefits for print shops, studios, operators, and customers.
 */
export function HomeBenefitsSection({ groups }: HomeBenefitsSectionProps) {
  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
      {groups.map((group) => (
        <div key={group.role} className="border-t border-[var(--color-border-subtle)] pt-4">
          <h3 className="text-base font-semibold text-[var(--color-text-primary)]">{group.role}</h3>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{group.summary}</p>
          <ul className="mt-3 space-y-1.5 text-sm text-[var(--color-text-secondary)]">
            {group.points.map((point) => (
              <li key={point} className="flex gap-2">
                <span aria-hidden="true" className="font-semibold text-[var(--color-accent)]">
                  —
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
