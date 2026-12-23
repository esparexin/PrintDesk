import type { Ref, TextareaHTMLAttributes } from 'react';
import { FieldFrame } from './FormField';

export interface TextareaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | null | undefined;
  ref?: Ref<HTMLTextAreaElement> | undefined;
}

/**
 * Accessible multiline text primitive matching FormField contrast, focus rings, and 16px mobile sizing.
 */
export function TextareaField({
  id,
  label,
  hint,
  error,
  ref,
  className = '',
  ...textareaProps
}: TextareaFieldProps) {
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error}>
      {(describedBy) => (
        <textarea
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`w-full resize-none scroll-mt-6 scroll-mb-28 rounded-[var(--radius-md)] border bg-[var(--color-surface)] px-3 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] disabled:cursor-not-allowed disabled:bg-[var(--color-surface-subtle)] disabled:text-[var(--color-text-secondary)] sm:text-sm ${
            error ? 'border-[var(--color-danger)]' : 'border-[var(--color-border-strong)]'
          } ${className}`}
          {...textareaProps}
        />
      )}
    </FieldFrame>
  );
}
