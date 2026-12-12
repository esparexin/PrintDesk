import type { FaqEntry } from '../../lib/site/faq';

export interface FaqAccordionProps {
  entries: readonly FaqEntry[];
}

/**
 * Search-crawlable expandable FAQ list using native disclosure elements without extra client JS.
 */
export function FaqAccordion({ entries }: FaqAccordionProps) {
  return (
    <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
      {entries.map((entry) => (
        <details key={entry.id} className="group px-4 py-1 sm:px-6">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-left text-base font-medium text-[var(--color-text-primary)] marker:content-none">
            <span>{entry.question}</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="h-5 w-5 shrink-0 text-[var(--color-text-secondary)] transition-transform group-open:rotate-180"
              fill="none"
            >
              <path
                d="M5 7.5L10 12.5L15 7.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </summary>
          <p className="pb-4 pr-8 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {entry.answer}
          </p>
        </details>
      ))}
    </div>
  );
}
