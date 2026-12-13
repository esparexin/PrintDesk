'use client';

import type { PhysicalDimensionUnit } from '@printdesk/contracts';
import { fromMillimeters, toMillimeters } from '@printdesk/print-engine';

export interface PhysicalDimensionInputsProps {
  widthMm: number;
  heightMm: number;
  unit: PhysicalDimensionUnit;
  minMm: number;
  disabled: boolean;
  onChange: (nextWidthMm: number, nextHeightMm: number) => void;
}

const INPUT_CLASS =
  'min-h-11 sm:min-h-9 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-base sm:text-sm tabular-nums text-[var(--color-text-primary)]';

/** Shared physical width and height inputs supporting mm, cm, and inch conversions. */
export function PhysicalDimensionInputs({
  widthMm,
  heightMm,
  unit,
  minMm,
  disabled,
  onChange,
}: PhysicalDimensionInputsProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
        Width ({unit})
        <input
          type="number"
          step="0.5"
          min={1}
          disabled={disabled}
          value={fromMillimeters(widthMm, unit)}
          onChange={(e) =>
            onChange(Math.max(minMm, toMillimeters(Number(e.target.value) || 10, unit)), heightMm)
          }
          className={INPUT_CLASS}
        />
      </label>
      <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
        Height ({unit})
        <input
          type="number"
          step="0.5"
          min={1}
          disabled={disabled}
          value={fromMillimeters(heightMm, unit)}
          onChange={(e) =>
            onChange(widthMm, Math.max(minMm, toMillimeters(Number(e.target.value) || 10, unit)))
          }
          className={INPUT_CLASS}
        />
      </label>
    </div>
  );
}
