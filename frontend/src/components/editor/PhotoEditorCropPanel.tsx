'use client';

import {
  DEFAULT_IMAGE_TRANSFORM,
  STANDARD_PHOTO_PRESETS,
  type ImageTransform,
  type LayoutPlacement,
  type PhysicalDimensionUnit,
} from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';
import { RangeField } from '../ui/RangeField';
import { SelectField } from '../ui/SelectField';
import { PhysicalDimensionInputs } from './PhysicalDimensionInputs';

export interface PhotoEditorCropPanelProps {
  item: LayoutPlacement;
  unit: PhysicalDimensionUnit;
  disabled: boolean;
  onUpdateTransform: (patch: Partial<ImageTransform>) => void;
  onResizePhysical: (wMm: number, hMm: number) => void;
}

/** Contextual crop, freeform ratio lock, physical sizing, rotation, flip, zoom, and perspective panel. */
export function PhotoEditorCropPanel(props: PhotoEditorCropPanelProps) {
  const { item, unit, disabled, onUpdateTransform, onResizePhysical } = props;
  const { crop, perspective } = item.transform;
  const setTilt = (percent: number) => {
    const d = percent / 100;
    onUpdateTransform({
      perspective: {
        tl: { x: d, y: 0 },
        tr: { x: 1 - d, y: 0 },
        br: { x: 1, y: 1 },
        bl: { x: 0, y: 1 },
      },
    });
  };

  return (
    <div className="flex flex-col gap-3 text-xs">
      <SelectField
        id="editor-photo-preset"
        label="Photo preset"
        value={crop.presetId}
        disabled={disabled}
        onChange={(e) => {
          const found = STANDARD_PHOTO_PRESETS.find((p) => p.id === e.target.value);
          if (!found) return;
          const ratio = found.widthMm && found.heightMm ? found.widthMm / found.heightMm : null;
          onUpdateTransform({
            crop: {
              ...crop,
              presetId: found.id,
              targetAspectRatio: ratio,
              aspectLocked: Boolean(ratio),
            },
          });
          if (found.widthMm && found.heightMm) onResizePhysical(found.widthMm, found.heightMm);
        }}
        options={STANDARD_PHOTO_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
      />
      <PhysicalDimensionInputs
        widthMm={item.widthMm}
        heightMm={item.heightMm}
        unit={unit}
        minMm={5}
        disabled={disabled}
        onChange={onResizePhysical}
      />
      <CheckboxField
        label="Lock crop aspect ratio"
        checked={crop.aspectLocked}
        disabled={disabled}
        onChange={(checked) =>
          onUpdateTransform({
            crop: {
              ...crop,
              aspectLocked: checked,
              targetAspectRatio: checked ? item.widthMm / item.heightMm : null,
            },
          })
        }
      />
      <RangeField
        label="Rotate"
        value={item.transform.rotationDeg}
        displayValue={`${item.transform.rotationDeg}°`}
        min={-180}
        max={180}
        disabled={disabled}
        onChange={(rotationDeg) => onUpdateTransform({ rotationDeg })}
      />
      <RangeField
        label="Zoom"
        value={item.transform.zoom}
        displayValue={`${item.transform.zoom.toFixed(1)}×`}
        min={1}
        max={4}
        step={0.1}
        disabled={disabled}
        onChange={(zoom) => onUpdateTransform({ zoom })}
      />
      <RangeField
        label="Perspective tilt"
        value={Math.round(perspective.tl.x * 100)}
        displayValue={`${Math.round(perspective.tl.x * 100)}%`}
        min={-20}
        max={20}
        disabled={disabled}
        onChange={setTilt}
      />
      <div className="grid grid-cols-3 gap-1.5 pt-1">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => onUpdateTransform({ flipX: !item.transform.flipX })}
        >
          Flip H
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => onUpdateTransform({ flipY: !item.transform.flipY })}
        >
          Flip V
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => onUpdateTransform(DEFAULT_IMAGE_TRANSFORM)}
        >
          Reset
        </Button>
      </div>
    </div>
  );
}
