'use client';

import { DEFAULT_IMAGE_ADJUSTMENTS, type ImageAdjustments } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { RangeField } from '../ui/RangeField';
import { StatusBadge } from '../ui/StatusBadge';

export interface PhotoEditorAdjustPanelProps {
  adjustments: ImageAdjustments;
  selectedCount: number;
  blurScore: number;
  suggestedAutoEnhance: ImageAdjustments | null;
  disabled: boolean;
  onChange: (patch: Partial<ImageAdjustments>) => void;
}

const PRIMARY_FIELDS: Array<{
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
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'sharpening', label: 'Sharpening', min: 0, max: 100 },
];

const FINE_TUNE_FIELDS: typeof PRIMARY_FIELDS = [
  { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
  { key: 'temperature', label: 'Temperature', min: -100, max: 100 },
  { key: 'tint', label: 'Tint', min: -100, max: 100 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
  { key: 'noiseReduction', label: 'Noise Reduction', min: 0, max: 100 },
];

/** Tone, color, sharpening, noise reduction, Auto Enhance, and blur indicator supporting batch edits. */
export function PhotoEditorAdjustPanel(props: PhotoEditorAdjustPanelProps) {
  const { adjustments, selectedCount, blurScore, suggestedAutoEnhance, disabled, onChange } = props;
  const isBlurry = blurScore > 0 && blurScore < 80;

  const renderSliderGrid = (fields: typeof PRIMARY_FIELDS) => (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
      {fields.map((field) => (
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
  );

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="grid grid-cols-2 gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || !suggestedAutoEnhance}
          onClick={() => suggestedAutoEnhance && onChange(suggestedAutoEnhance)}
        >
          Auto Enhance
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => onChange(DEFAULT_IMAGE_ADJUSTMENTS)}
        >
          Reset Tone
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-[var(--color-text-secondary)]">
        <StatusBadge tone={isBlurry ? 'warning' : 'success'}>
          {isBlurry ? 'Soft focus' : 'Clear focus'}
        </StatusBadge>
        {selectedCount > 1 && <span>Batch editing {selectedCount} photos</span>}
      </div>

      {renderSliderGrid(PRIMARY_FIELDS)}

      <details className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-2.5 py-1.5">
        <summary className="cursor-pointer select-none font-medium text-[var(--color-text-secondary)]">
          Fine-tune color & noise
        </summary>
        <div className="mt-2">{renderSliderGrid(FINE_TUNE_FIELDS)}</div>
      </details>
    </div>
  );
}
