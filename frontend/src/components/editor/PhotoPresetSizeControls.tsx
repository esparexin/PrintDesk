'use client';

import {
  isPassportPhotoPreset,
  STANDARD_PHOTO_PRESETS,
  type LayoutPlacement,
} from '@printdesk/contracts';
import type { NormalizedFaceDetection, PresetFitStrategy } from '@printdesk/editor-core';
import { Button } from '../ui/Button';
import { SelectField } from '../ui/SelectField';

export interface PhotoPresetSizeControlsProps {
  item: LayoutPlacement;
  imgRatio: number;
  disabled: boolean;
  onApplyPreset: (
    presetId: string,
    widthMm: number | null,
    heightMm: number | null,
    imgRatio: number,
    strategy?: PresetFitStrategy,
  ) => void;
  pendingFaces?: readonly NormalizedFaceDetection[] | null | undefined;
  onAlignPassport: () => void;
  onSelectFace: (index: number) => void;
  onCancelFace: () => void;
}

/** Immediate Photo Preset Sizes selector with non-destructive auto-crop and passport alignment. */
export function PhotoPresetSizeControls({
  item,
  imgRatio,
  disabled,
  onApplyPreset,
  pendingFaces,
  onAlignPassport,
  onSelectFace,
  onCancelFace,
}: PhotoPresetSizeControlsProps) {
  const { crop } = item.transform;

  return (
    <div className="flex flex-col gap-2">
      <SelectField
        id="editor-photo-preset"
        label="Photo Preset Sizes"
        value={crop.presetId}
        disabled={disabled}
        onChange={(e) => {
          const found = STANDARD_PHOTO_PRESETS.find((p) => p.id === e.target.value);
          if (found) {
            onApplyPreset(found.id, found.widthMm, found.heightMm, imgRatio, 'crop_to_preset');
          }
        }}
        options={STANDARD_PHOTO_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
      />
      {isPassportPhotoPreset(crop.presetId) && (
        <div className="flex flex-col gap-1.5">
          <Button variant="secondary" size="sm" disabled={disabled} onClick={onAlignPassport}>
            Passport Face Align
          </Button>
          {pendingFaces && (
            <div
              role="region"
              aria-label="Multiple faces detected"
              className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-2 text-[11px]"
            >
              <span className="w-full text-[var(--color-text-secondary)]">
                Choose a face to align:
              </span>
              {pendingFaces.map((_, idx) => (
                <Button
                  key={idx}
                  variant="secondary"
                  size="sm"
                  disabled={disabled}
                  onClick={() => onSelectFace(idx)}
                >
                  Face {idx + 1}
                </Button>
              ))}
              <Button variant="secondary" size="sm" disabled={disabled} onClick={onCancelFace}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
