import type { WorkflowStep } from '../../lib/site/workflowData';

export interface WorkflowStepsSectionProps {
  steps: readonly WorkflowStep[];
  showDetails?: boolean;
  compact?: boolean;
}

/**
 * Editorial numbered workflow list linking counter QR scanning to browser printing and cleanup.
 */
export function WorkflowStepsSection({
  steps,
  showDetails = false,
  compact = false,
}: WorkflowStepsSectionProps) {
  return (
    <ol className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
      {steps.map((step) => (
        <li
          key={step.number}
          className={`grid grid-cols-[2.25rem_1fr] items-start gap-3 px-4 sm:gap-4 sm:px-6 ${
            compact ? 'py-3.5' : 'py-5'
          }`}
        >
          <span className="tabular-nums pt-0.5 text-sm font-semibold text-[var(--color-accent)]">
            0{step.number}
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
              {step.title}
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {step.description}
            </p>
            {showDetails && (
              <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">{step.detail}</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
