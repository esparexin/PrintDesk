import type { InputHTMLAttributes, ReactNode, Ref } from 'react';

export interface FieldFrameProps {
  id: string;
  label: string;
  labelHidden?: boolean | undefined;
  hint?: string | undefined;
  error?: string | null | undefined;
  children: (describedBy: string | undefined) => ReactNode;
}

/**
 * Shared accessible label, hint, and error container preserving ARIA associations across inputs.
 */
export function FieldFrame({
  id,
  label,
  labelHidden = false,
  hint,
  error,
  children,
}: FieldFrameProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className={labelHidden ? 'sr-only' : 'text-sm font-medium text-[var(--color-text-primary)]'}
      >
        {label}
      </label>
      {children(describedBy)}
      {hint && (
        <p id={hintId} className="text-xs text-[var(--color-text-secondary)]">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

export interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  labelHidden?: boolean | undefined;
  hint?: string | undefined;
  error?: string | null | undefined;
  ref?: Ref<HTMLInputElement> | undefined;
}

/**
 * Accessible form input primitive with 16px mobile font sizing, hint, and error associations.
 */
export function FormField({
  id,
  label,
  labelHidden = false,
  hint,
  error,
  ref,
  className = '',
  ...inputProps
}: FormFieldProps) {
  return (
    <FieldFrame id={id} label={label} labelHidden={labelHidden} hint={hint} error={error}>
      {(describedBy) => (
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`min-h-11 w-full scroll-mt-6 scroll-mb-28 rounded-[var(--radius-md)] border bg-[var(--color-surface)] px-3 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] disabled:cursor-not-allowed disabled:bg-[var(--color-surface-subtle)] disabled:text-[var(--color-text-secondary)] sm:text-sm ${
            error ? 'border-[var(--color-danger)]' : 'border-[var(--color-border-strong)]'
          } ${className}`}
          {...inputProps}
        />
      )}
    </FieldFrame>
  );
}
