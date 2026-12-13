'use client';

import { useId, type ReactNode } from 'react';

export interface CheckboxFieldProps {
  id?: string | undefined;
  name?: string | undefined;
  label: string;
  labelHidden?: boolean | undefined;
  checked: boolean;
  disabled?: boolean | undefined;
  describedBy?: string | undefined;
  onChange: (checked: boolean) => void;
  children?: ReactNode | undefined;
  className?: string | undefined;
}

/**
 * Accessible checkbox primitive guaranteeing a 44px touch target and consistent accent styling.
 */
export function CheckboxField({
  id,
  name,
  label,
  labelHidden = false,
  checked,
  disabled = false,
  describedBy,
  onChange,
  children,
  className = '',
}: CheckboxFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <label
      htmlFor={inputId}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-[var(--color-text-primary)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 ${
        labelHidden ? 'min-w-11 justify-center' : ''
      } ${className}`}
    >
      <input
        id={inputId}
        name={name}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={labelHidden ? label : undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 cursor-pointer rounded-[var(--radius-sm)] accent-[var(--color-accent)] disabled:cursor-not-allowed"
      />
      {!labelHidden && (
        <span className="font-medium text-[var(--color-text-primary)]">{children ?? label}</span>
      )}
    </label>
  );
}
