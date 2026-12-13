'use client';

import { useState } from 'react';
import type { PhysicalDimensionUnit } from '@printdesk/contracts';
import { fromMillimeters, toMillimeters } from '@printdesk/print-engine';

export interface PhysicalDimensionInputsProps {
  widthMm: number;
  heightMm: number;
  unit: PhysicalDimensionUnit;
  minMm: number;
  disabled: boolean;
  onChange: (axis: 'widthMm' | 'heightMm', valueMm: number) => void;
}

const INPUT_CLASS =
  'min-h-11 sm:min-h-9 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-base sm:text-sm tabular-nums text-[var(--color-text-primary)]';

/** Shared physical width and height inputs committing clamped mm values on blur or Enter. */
export function PhysicalDimensionInputs({
  widthMm,
  heightMm,
  unit,
  minMm,
  disabled,
  onChange,
}: PhysicalDimensionInputsProps) {
  const [draft, setDraft] = useState<{ axis: 'widthMm' | 'heightMm'; value: string } | null>(null);
  const fields = [
    { axis: 'widthMm', label: 'Width', mm: widthMm },
    { axis: 'heightMm', label: 'Height', mm: heightMm },
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-2">
      {fields.map(({ axis, label, mm }) => (
        <label
          key={axis}
          className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]"
        >
          {label} ({unit})
          <input
            type="number"
            step="any"
            min={fromMillimeters(minMm, unit)}
            disabled={disabled}
            value={draft?.axis === axis ? draft.value : String(fromMillimeters(mm, unit))}
            onChange={(e) => setDraft({ axis, value: e.target.value })}
            onBlur={() => {
              if (draft?.axis !== axis) return;
              setDraft(null);
              const parsed = Number(draft.value.trim());
              if (Number.isFinite(parsed) && parsed > 0) {
                onChange(axis, Math.max(minMm, toMillimeters(parsed, unit)));
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            className={INPUT_CLASS}
          />
        </label>
      ))}
    </div>
  );
}
