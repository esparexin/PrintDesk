import type { Ref, SelectHTMLAttributes } from 'react';
import { FieldFrame } from './FormField';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
  labelHidden?: boolean | undefined;
  hint?: string | undefined;
  error?: string | null | undefined;
  ref?: Ref<HTMLSelectElement> | undefined;
  options: readonly SelectOption[];
}

/**
 * Accessible select primitive ensuring >= 44px tap targets and 16px mobile text sizing.
 */
export function SelectField({
  id,
  label,
  labelHidden = false,
  hint,
  error,
  ref,
  options,
  className = '',
  ...selectProps
}: SelectFieldProps) {
  return (
    <FieldFrame id={id} label={label} labelHidden={labelHidden} hint={hint} error={error}>
      {(describedBy) => (
        <select
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`min-h-11 w-full scroll-mt-6 scroll-mb-28 rounded-[var(--radius-md)] border bg-[var(--color-surface)] px-3 py-2 text-base text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:bg-[var(--color-surface-subtle)] disabled:text-[var(--color-text-secondary)] sm:text-sm ${
            error ? 'border-[var(--color-danger)]' : 'border-[var(--color-border-strong)]'
          } ${className}`}
          {...selectProps}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldFrame>
  );
}
