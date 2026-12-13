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
  onChange: (nextWidthMm: number, nextHeightMm: number) => void;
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
  const [widthDraft, setWidthDraft] = useState<string | null>(null);
  const [heightDraft, setHeightDraft] = useState<string | null>(null);

  const commitDimension = (axis: 'w' | 'h', draft: string | null) => {
    const parsed = draft === null ? NaN : Number(draft.trim());
    if (axis === 'w') {
      setWidthDraft(null);
      if (Number.isFinite(parsed) && parsed > 0) {
        onChange(Math.max(minMm, toMillimeters(parsed, unit)), heightMm);
      }
      return;
    }
    setHeightDraft(null);
    if (Number.isFinite(parsed) && parsed > 0) {
      onChange(widthMm, Math.max(minMm, toMillimeters(parsed, unit)));
    }
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
        Width ({unit})
        <input
          type="number"
          step="0.5"
          min={1}
          disabled={disabled}
          value={widthDraft ?? String(fromMillimeters(widthMm, unit))}
          onFocus={(e) => setWidthDraft(e.target.value)}
          onChange={(e) => setWidthDraft(e.target.value)}
          onBlur={() => commitDimension('w', widthDraft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDimension('w', widthDraft);
              e.currentTarget.blur();
            }
          }}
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
          value={heightDraft ?? String(fromMillimeters(heightMm, unit))}
          onFocus={(e) => setHeightDraft(e.target.value)}
          onChange={(e) => setHeightDraft(e.target.value)}
          onBlur={() => commitDimension('h', heightDraft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDimension('h', heightDraft);
              e.currentTarget.blur();
            }
          }}
          className={INPUT_CLASS}
        />
      </label>
    </div>
  );
}
