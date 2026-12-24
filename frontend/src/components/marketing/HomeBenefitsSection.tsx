import type { BenefitGroup } from '../../lib/site/featuresData';

export interface HomeBenefitsSectionProps {
  groups: readonly BenefitGroup[];
}

/**
 * Hand-crafted editorial two-row comparison stacked in one mobile column and two desktop columns.
 */
export function HomeBenefitsSection({ groups }: HomeBenefitsSectionProps) {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
      {groups.map((group) => (
        <div key={group.role} className="border-l-2 border-[var(--color-accent)] pl-4">
          <h3 className="text-base font-semibold text-[var(--color-text-primary)]">{group.role}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {group.summary}
          </p>
        </div>
      ))}
    </div>
  );
}
