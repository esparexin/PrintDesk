'use client';

import { useId, useState, type ReactNode } from 'react';

export interface DisclosureSectionProps {
  title: string;
  summary?: string | undefined;
  open?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  disabled?: boolean | undefined;
  variant?: 'section' | 'nested';
  children: ReactNode;
}

/** Accessible collapsible disclosure section with 44px mobile touch target and optional summary. */
export function DisclosureSection({
  title,
  summary,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  disabled = false,
  variant = 'section',
  children,
}: DisclosureSectionProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const contentId = useId();
  const isOpen = controlledOpen ?? uncontrolledOpen;

  const toggle = () => {
    if (disabled) return;
    const next = !isOpen;
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  const wrapperClass =
    variant === 'section'
      ? 'rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)]'
      : 'rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)]';

  return (
    <section className={wrapperClass}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? contentId : undefined}
        disabled={disabled}
        onClick={toggle}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs font-semibold text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9"
      >
        <span className="truncate">{title}</span>
        <span className="flex shrink-0 items-center gap-1.5 font-normal text-[var(--color-text-secondary)]">
          {summary && <span className="max-w-[140px] truncate tabular-nums">{summary}</span>}
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            fill="none"
          >
            <path
              d="M4 6l4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>
      {isOpen && (
        <div id={contentId} className="border-t border-[var(--color-border-subtle)] px-2.5 py-2.5">
          {children}
        </div>
      )}
    </section>
  );
}
