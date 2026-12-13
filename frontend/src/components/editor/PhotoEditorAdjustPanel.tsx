'use client';

import { DEFAULT_IMAGE_ADJUSTMENTS, type ImageAdjustments } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { RangeField } from '../ui/RangeField';

export interface PhotoEditorAdjustPanelProps {
  adjustments: ImageAdjustments;
  selectedCount: number;
  blurScore: number;
  suggestedAutoEnhance: ImageAdjustments | null;
  disabled: boolean;
  onChange: (patch: Partial<ImageAdjustments>) => void;
}

const SLIDER_FIELDS: Array<{
  key: keyof Pick<
    ImageAdjustments,
    | 'brightness'
    | 'contrast'
    | 'exposure'
    | 'saturation'
    | 'temperature'
    | 'tint'
    | 'highlights'
    | 'shadows'
    | 'sharpening'
    | 'noiseReduction'
  >;
  label: string;
  min: number;
  max: number;
}> = [
  { key: 'brightness', label: 'Brightness', min: -100, max: 100 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'temperature', label: 'Temperature', min: -100, max: 100 },
  { key: 'tint', label: 'Tint', min: -100, max: 100 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
  { key: 'sharpening', label: 'Sharpening', min: 0, max: 100 },
  { key: 'noiseReduction', label: 'Noise Reduction', min: 0, max: 100 },
];

/** Tone, color, sharpening, noise reduction, Auto Enhance, and blur indicator supporting batch edits. */
export function PhotoEditorAdjustPanel(props: PhotoEditorAdjustPanelProps) {
  const { adjustments, selectedCount, blurScore, suggestedAutoEnhance, disabled, onChange } = props;
  const isBlurry = blurScore > 0 && blurScore < 80;

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <Button
          variant="secondary"
          disabled={disabled || !suggestedAutoEnhance}
          onClick={() => suggestedAutoEnhance && onChange(suggestedAutoEnhance)}
        >
          Auto Enhance
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => onChange(DEFAULT_IMAGE_ADJUSTMENTS)}
        >
          Reset Tone
        </Button>
      </div>

      <p className="text-[11px] text-[var(--color-text-secondary)]">
        {selectedCount > 1 ? `Batch editing ${selectedCount} selected photos · ` : ''}
        Focus check: {isBlurry ? 'Low sharpness detected' : 'Sharpness looks clear'}
      </p>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
        {SLIDER_FIELDS.map((field) => (
          <RangeField
            key={field.key}
            label={field.label}
            min={field.min}
            max={field.max}
            disabled={disabled}
            value={adjustments[field.key]}
            onChange={(val) => onChange({ [field.key]: val })}
          />
        ))}
      </div>
    </div>
  );
}
