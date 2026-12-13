'use client';

import { DEFAULT_IMAGE_ADJUSTMENTS, type ImageAdjustments } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { DisclosureSection } from '../ui/DisclosureSection';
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

/** Tone, color, sharpening, noise reduction, Auto Enhance, and blur warning supporting batch edits. */
export function PhotoEditorAdjustPanel(props: PhotoEditorAdjustPanelProps) {
  const { adjustments, selectedCount, blurScore, suggestedAutoEnhance, disabled, onChange } = props;
  const isBlurry = blurScore > 0 && blurScore < 80;

  const renderSliderGrid = (fields: typeof PRIMARY_FIELDS) => (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-1">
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

      {(isBlurry || selectedCount > 1) && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-[var(--color-text-secondary)]">
          {isBlurry && <StatusBadge tone="warning">Soft focus</StatusBadge>}
          {selectedCount > 1 && <span>Batch editing {selectedCount} photos</span>}
        </div>
      )}

      {renderSliderGrid(PRIMARY_FIELDS)}

      <DisclosureSection title="Fine-tune color & noise" variant="nested" defaultOpen={false}>
        {renderSliderGrid(FINE_TUNE_FIELDS)}
      </DisclosureSection>
    </div>
  );
}
