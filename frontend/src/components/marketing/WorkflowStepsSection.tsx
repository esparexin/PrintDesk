import type { WorkflowStep } from '../../lib/site/workflowData';

export interface WorkflowStepsSectionProps {
  steps: readonly WorkflowStep[];
  showDetails?: boolean;
  compact?: boolean;
}

/**
 * Displays the 5-step QR-to-print lifecycle while clearly marking core versus upcoming steps.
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
          className={`grid grid-cols-1 gap-1.5 px-4 sm:grid-cols-[2.5rem_1fr_auto] sm:items-start sm:gap-4 sm:px-6 ${
            compact ? 'py-3' : 'py-5'
          }`}
        >
          <span className="tabular-nums text-sm font-semibold text-[var(--color-accent)]">
            0{step.number}
          </span>
          <div>
            <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
              {step.title}
            </h3>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{step.description}</p>
            {showDetails && (
              <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">{step.detail}</p>
            )}
          </div>
          <span
            className={`text-xs font-medium sm:text-right ${
              step.statusLabel === 'Core module'
                ? 'text-[var(--color-accent)]'
                : 'text-[var(--color-text-secondary)]'
            }`}
          >
            {step.statusLabel}
          </span>
        </li>
      ))}
    </ol>
  );
}
