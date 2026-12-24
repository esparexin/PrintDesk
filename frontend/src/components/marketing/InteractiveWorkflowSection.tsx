'use client';

import { useEffect, useState } from 'react';
import { INTERACTIVE_WORKFLOW_STEPS } from '../../lib/site/homepageData';
import { Button } from '../ui/Button';
import { WorkflowStagePreview } from './WorkflowStagePreview';

/**
 * Interactive 6-step phone-to-printer walkthrough with reduced-motion-safe auto-play.
 */
export function InteractiveWorkflowSection() {
  const [stepId, setStepId] = useState<number>(1);
  const [autoPlay, setAutoPlay] = useState(true);
  const [hasTransitioned, setHasTransitioned] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!autoPlay || reduced) return;
    const timer = window.setInterval(() => {
      setHasTransitioned(true);
      setStepId((prev) => (prev % INTERACTIVE_WORKFLOW_STEPS.length) + 1);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [autoPlay]);

  const active =
    INTERACTIVE_WORKFLOW_STEPS.find((s) => s.id === stepId) ?? INTERACTIVE_WORKFLOW_STEPS[0];

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-2xl">
            How an order moves from phone to printer
          </h2>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Tap any step to watch the screen transition.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={autoPlay}
          onClick={() => setAutoPlay((prev) => !prev)}
        >
          Auto-play: {autoPlay ? 'On' : 'Off'}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] lg:col-span-6">
          {INTERACTIVE_WORKFLOW_STEPS.map((step) => {
            const isCurrent = step.id === stepId;
            return (
              <Button
                key={step.id}
                variant="ghost"
                size="md"
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => {
                  setAutoPlay(false);
                  setHasTransitioned(true);
                  setStepId(step.id);
                }}
                className={`w-full justify-between rounded-none px-3.5 py-2.5 text-left text-xs ${
                  isCurrent
                    ? 'bg-[var(--color-accent-subtle)] font-semibold text-[var(--color-accent)]'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-primary)]'
                }`}
              >
                <span>{step.title}</span>
                <span aria-hidden="true" className="text-[var(--color-text-secondary)]">
                  {isCurrent ? '→' : ''}
                </span>
              </Button>
            );
          })}
        </div>

        <div className="border-l-2 border-[var(--color-accent)] py-1 pl-4 lg:col-span-6">
          {active && (
            <div key={active.id} className={hasTransitioned ? 'pd-step-enter' : undefined}>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">{active.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {active.description}
              </p>
              <div className="mt-4">
                <div className="mb-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
                  {active.uiTitle}
                </div>
                <WorkflowStagePreview stepId={active.id} />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
