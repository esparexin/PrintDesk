'use client';

import { useId } from 'react';

export interface RangeFieldProps {
  id?: string | undefined;
  label: string;
  value: number;
  displayValue?: string | undefined;
  min: number;
  max: number;
  step?: number | undefined;
  disabled?: boolean | undefined;
  onChange: (value: number) => void;
  className?: string | undefined;
}

/**
 * Accessible slider control with tabular numeric readout and centralized accent track styling.
 */
export function RangeField({
  id,
  label,
  value,
  displayValue,
  min,
  max,
  step = 1,
  disabled = false,
  onChange,
  className = '',
}: RangeFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className={`flex flex-col gap-1 text-xs ${className}`}>
      <div className="flex items-center justify-between gap-2 font-medium text-[var(--color-text-secondary)]">
        <label htmlFor={inputId}>{label}</label>
        <span className="tabular-nums text-[var(--color-text-primary)]">
          {displayValue ?? String(value)}
        </span>
      </div>
      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-h-8 w-full cursor-pointer accent-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50"
      />
    </div>
  );
}
