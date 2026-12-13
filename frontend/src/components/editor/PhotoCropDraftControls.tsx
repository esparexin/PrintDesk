'use client';

import type { NormalizedCropRect } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';

export function PhotoCropDraftControls({
  crop,
  disabled,
  onLock,
  onFinish,
  onReset,
}: {
  crop: NormalizedCropRect;
  disabled: boolean;
  onLock: (locked: boolean) => void;
  onFinish: (apply: boolean) => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="grid grid-cols-2 gap-1.5">
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => onFinish(true)}>
          Resize
        </Button>
        <Button variant="primary" size="sm" aria-pressed="true" disabled={disabled}>
          Crop source
        </Button>
      </div>
      <CheckboxField
        label="Lock crop aspect ratio"
        checked={crop.aspectLocked}
        disabled={disabled}
        onChange={onLock}
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={disabled} onClick={() => onFinish(true)}>
          Apply crop
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => onFinish(false)}>
          Cancel crop
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={onReset}>
          Reset crop
        </Button>
      </div>
      <p className="text-[11px] text-[var(--color-text-secondary)]">
        Press Enter to apply crop or Esc to cancel.
      </p>
    </div>
  );
}
