'use client';

import { useId, type CSSProperties, type ReactNode } from 'react';

export interface RangeFieldProps {
  id?: string | undefined;
  label: string;
  value: number;
  displayValue?: string | undefined;
  headerControl?: ReactNode | undefined;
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
  headerControl,
  min,
  max,
  step = 1,
  disabled = false,
  onChange,
  className = '',
}: RangeFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const clamped = Math.min(max, Math.max(min, value));
  const progressPct = ((clamped - min) / Math.max(1e-6, max - min)) * 100;
  const formatted = displayValue ?? String(value);

  return (
    <div className={`flex flex-col gap-1 text-xs ${className}`}>
      <div className="flex items-center justify-between gap-2 font-medium text-[var(--color-text-secondary)]">
        <label htmlFor={inputId}>{label}</label>
        {headerControl ?? (
          <span className="tabular-nums text-[var(--color-text-primary)]">{formatted}</span>
        )}
      </div>
      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        aria-valuetext={formatted}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--slider-progress': `${progressPct}%` } as CSSProperties}
        className="pd-range min-h-11 w-full disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-8"
      />
    </div>
  );
}
