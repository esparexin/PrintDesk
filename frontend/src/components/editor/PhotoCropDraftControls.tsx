'use client';

import type { NormalizedCropRect } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';

/** Immediate-commit inline crop controls without modal Apply/Cancel confirmation steps. */
export function PhotoCropDraftControls({
  crop,
  disabled,
  onLock,
  onReset,
  onDone,
}: {
  crop: NormalizedCropRect;
  disabled: boolean;
  onLock: (locked: boolean) => void;
  onReset: () => void;
  onDone: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 text-xs">
      <CheckboxField
        label="Lock crop aspect ratio"
        checked={crop.aspectLocked}
        disabled={disabled}
        onChange={onLock}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" size="sm" disabled={disabled} onClick={onDone}>
          Done cropping
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={onReset}>
          Reset crop
        </Button>
      </div>
      <p className="text-[11px] text-[var(--color-text-secondary)]">
        Drag handles to crop immediately. Esc exits crop mode.
      </p>
    </div>
  );
}
