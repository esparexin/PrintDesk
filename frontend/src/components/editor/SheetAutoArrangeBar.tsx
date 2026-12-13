'use client';

import { useState } from 'react';
import { Button } from '../ui/Button';

export interface SheetAutoArrangeBarProps {
  disabled: boolean;
  onAutoArrange: (
    mode: { kind: 'count'; copiesPerTemplate: number } | { kind: 'fill_page' },
  ) => void;
}

/** Auto-arrangement controls for exact copy counts and single/multi-page page fill. */
export function SheetAutoArrangeBar({ disabled, onAutoArrange }: SheetAutoArrangeBarProps) {
  const [copiesInput, setCopiesInput] = useState(8);
  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-[var(--color-border-subtle)] pt-2.5">
      <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
        Copies
        <input
          type="number"
          min={1}
          max={120}
          disabled={disabled}
          value={copiesInput}
          onChange={(e) => setCopiesInput(Math.max(1, Math.min(120, Number(e.target.value) || 1)))}
          className="min-h-11 w-20 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-base tabular-nums text-[var(--color-text-primary)] sm:min-h-9 sm:text-sm"
        />
      </label>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        onClick={() => onAutoArrange({ kind: 'count', copiesPerTemplate: copiesInput })}
      >
        Auto Arrange
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        onClick={() => onAutoArrange({ kind: 'fill_page' })}
      >
        Fill Page
      </Button>
    </div>
  );
}
