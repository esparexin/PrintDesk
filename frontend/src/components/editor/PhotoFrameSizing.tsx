'use client';

import {
  IMAGE_FIT_MODES,
  PHOTO_FRAME_MM_SCHEMA,
  type ImageFitMode,
  type LayoutPlacement,
  type PhysicalDimensionUnit,
} from '@printdesk/contracts';
import { CheckboxField } from '../ui/CheckboxField';
import { SelectField } from '../ui/SelectField';
import { PhysicalDimensionInputs } from './PhysicalDimensionInputs';

interface PhotoFrameSizingProps {
  item: LayoutPlacement;
  unit: PhysicalDimensionUnit;
  disabled: boolean;
  onResizePhysical: (axis: 'widthMm' | 'heightMm', mm: number) => void;
  onUpdateFrame: (patch: Pick<LayoutPlacement, 'imageFit' | 'resizeAspectLocked'>) => void;
}

const fitLabels: Record<ImageFitMode, string> = {
  fit: 'Fit · Show the whole photo',
  fill: 'Fill · Cover the frame',
};

export function PhotoFrameSizing({
  item,
  unit,
  disabled,
  onResizePhysical,
  onUpdateFrame,
}: PhotoFrameSizingProps) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 font-medium text-[var(--color-text-secondary)]">Print frame</legend>
      <PhysicalDimensionInputs
        widthMm={item.widthMm}
        heightMm={item.heightMm}
        unit={unit}
        schema={PHOTO_FRAME_MM_SCHEMA}
        disabled={disabled}
        onChange={onResizePhysical}
      />
      <CheckboxField
        label="Lock resize aspect ratio"
        checked={Boolean(item.resizeAspectLocked)}
        disabled={disabled}
        onChange={(resizeAspectLocked) => onUpdateFrame({ resizeAspectLocked })}
      />
      <SelectField
        id="editor-image-fit"
        label="Image fit"
        value={item.imageFit ?? 'fit'}
        disabled={disabled}
        options={IMAGE_FIT_MODES.map((value) => ({ value, label: fitLabels[value] }))}
        onChange={(event) => {
          const imageFit = IMAGE_FIT_MODES.find((mode) => mode === event.target.value);
          if (imageFit) onUpdateFrame({ imageFit });
        }}
      />
    </fieldset>
  );
}
