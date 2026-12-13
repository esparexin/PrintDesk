'use client';

import {
  DEFAULT_IMAGE_TRANSFORM,
  STANDARD_PHOTO_PRESETS,
  type ImageTransform,
  type NormalizedCropRect,
  type LayoutPlacement,
  type PhysicalDimensionUnit,
} from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { PhotoCropDraftControls } from './PhotoCropDraftControls';
import { RangeField } from '../ui/RangeField';
import { SelectField } from '../ui/SelectField';
import { PhotoFrameSizing } from './PhotoFrameSizing';

export interface PhotoEditorCropPanelProps {
  item: LayoutPlacement;
  unit: PhysicalDimensionUnit;
  imgRatio: number;
  disabled: boolean;
  onUpdateTransform: (patch: Partial<ImageTransform>) => void;
  onApplyPreset: (
    presetId: string,
    widthMm: number | null,
    heightMm: number | null,
    imgRatio: number,
  ) => void;
  onToggleAspectLock: (locked: boolean, imgRatio: number) => void;
  cropDraft?: NormalizedCropRect | undefined;
  onStartCrop: () => void;
  onFinishCrop: (apply: boolean) => void;
  onResetCrop: () => void;
  onResizePhysical: (axis: 'widthMm' | 'heightMm', mm: number) => void;
  onUpdateFrame: (patch: Pick<LayoutPlacement, 'imageFit' | 'resizeAspectLocked'>) => void;
}

/** Contextual crop, freeform ratio lock, physical sizing, rotation, flip, zoom, and perspective panel. */
export function PhotoEditorCropPanel(props: PhotoEditorCropPanelProps) {
  const { item, imgRatio, disabled, onUpdateTransform, onApplyPreset, onToggleAspectLock } = props;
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

  if (props.cropDraft)
    return (
      <PhotoCropDraftControls
        crop={props.cropDraft}
        disabled={disabled}
        onLock={(locked) => onToggleAspectLock(locked, imgRatio)}
        onFinish={props.onFinishCrop}
        onReset={props.onResetCrop}
      />
    );

  return (
    <div className="flex flex-col gap-3 text-xs">
      <SelectField
        id="editor-photo-preset"
        label="Photo preset"
        value={crop.presetId}
        disabled={disabled}
        onChange={(e) => {
          const found = STANDARD_PHOTO_PRESETS.find((p) => p.id === e.target.value);
          if (found) onApplyPreset(found.id, found.widthMm, found.heightMm, imgRatio);
        }}
        options={STANDARD_PHOTO_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
      />
      <Button variant="secondary" size="sm" disabled={disabled} onClick={props.onStartCrop}>
        Crop photo
      </Button>
      <PhotoFrameSizing {...props} />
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
        label="Image zoom"
        value={item.transform.zoom}
        displayValue={`${item.transform.zoom.toFixed(1)}×`}
        min={1}
        max={4}
        step={0.1}
        disabled={disabled}
        onChange={(zoom) => onUpdateTransform({ zoom })}
      />
      <details className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-2.5 py-1.5">
        <summary className="cursor-pointer select-none font-medium text-[var(--color-text-secondary)]">
          Advanced geometry
        </summary>
        <div className="mt-2">
          <RangeField
            label="Perspective tilt"
            value={Math.round(perspective.tl.x * 100)}
            displayValue={`${Math.round(perspective.tl.x * 100)}%`}
            min={-20}
            max={20}
            disabled={disabled}
            onChange={setTilt}
          />
        </div>
      </details>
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
          onClick={() => onUpdateTransform({ ...DEFAULT_IMAGE_TRANSFORM, crop })}
        >
          Reset image transform
        </Button>
      </div>
    </div>
  );
}
