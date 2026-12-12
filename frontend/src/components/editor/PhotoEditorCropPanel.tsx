'use client';

import {
  DEFAULT_IMAGE_TRANSFORM,
  STANDARD_PHOTO_PRESETS,
  type ImageTransform,
  type LayoutPlacement,
  type PhysicalDimensionUnit,
} from '@printdesk/contracts';
import { Button } from '../ui/Button';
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
      <label className="flex min-h-10 items-center gap-2 font-medium text-[var(--color-text-primary)]">
        <input
          type="checkbox"
          disabled={disabled}
          checked={crop.aspectLocked}
          onChange={(e) =>
            onUpdateTransform({
              crop: {
                ...crop,
                aspectLocked: e.target.checked,
                targetAspectRatio: e.target.checked ? item.widthMm / item.heightMm : null,
              },
            })
          }
          className="h-4 w-4 accent-[var(--color-accent)]"
        />
        Lock crop aspect ratio
      </label>
      <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
        Rotate ({item.transform.rotationDeg}°)
        <input
          type="range"
          min={-180}
          max={180}
          disabled={disabled}
          value={item.transform.rotationDeg}
          onChange={(e) => onUpdateTransform({ rotationDeg: Number(e.target.value) })}
        />
      </label>
      <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
        Zoom ({item.transform.zoom.toFixed(1)}×)
        <input
          type="range"
          min={1}
          max={4}
          step={0.1}
          disabled={disabled}
          value={item.transform.zoom}
          onChange={(e) => onUpdateTransform({ zoom: Number(e.target.value) })}
        />
      </label>
      <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
        Perspective tilt ({Math.round(perspective.tl.x * 100)}%)
        <input
          type="range"
          min={-20}
          max={20}
          disabled={disabled}
          value={Math.round(perspective.tl.x * 100)}
          onChange={(e) => setTilt(Number(e.target.value))}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => onUpdateTransform({ flipX: !item.transform.flipX })}
        >
          Flip H
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => onUpdateTransform({ flipY: !item.transform.flipY })}
        >
          Flip V
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => onUpdateTransform(DEFAULT_IMAGE_TRANSFORM)}
        >
          Reset
        </Button>
      </div>
    </div>
  );
}
