'use client';

import type { NormalizedCropRect } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';

/** Click-away non-destructive crop controls without redundant Apply/Cancel confirmation buttons. */
export function PhotoCropDraftControls({
  crop,
  disabled,
  onLock,
  onReset,
}: {
  crop: NormalizedCropRect;
  disabled: boolean;
  onLock: (locked: boolean) => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-2.5 text-xs">
      <CheckboxField
        label="Lock crop aspect ratio"
        checked={crop.aspectLocked}
        disabled={disabled}
        onChange={onLock}
      />
      <Button variant="secondary" size="sm" disabled={disabled} onClick={onReset}>
        Reset crop
      </Button>
      <p className="text-[11px] text-[var(--color-text-secondary)]">
        Click empty canvas or press Enter to apply. Esc cancels.
      </p>
    </div>
  );
}
