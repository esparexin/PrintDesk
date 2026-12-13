'use client';

import type { ReactNode } from 'react';
import {
  DEFAULT_IMAGE_TRANSFORM,
  STANDARD_PHOTO_PRESETS,
  type ImageTransform,
  type LayoutPlacement,
  type NormalizedCropRect,
  type PhysicalDimensionUnit,
} from '@printdesk/contracts';
import { perspectiveFromTiltPercent } from '../../lib/editor/editorStateActions';
import { Button } from '../ui/Button';
import { DisclosureSection } from '../ui/DisclosureSection';
import { RangeField } from '../ui/RangeField';
import { SelectField } from '../ui/SelectField';
import { PhotoCropDraftControls } from './PhotoCropDraftControls';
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
  presetAction?: ReactNode;
}

/** Contextual crop tool, presets, physical frame sizing, common transforms, and advanced geometry. */
export function PhotoEditorCropPanel(props: PhotoEditorCropPanelProps) {
  const { item, imgRatio, disabled, onUpdateTransform, onApplyPreset, onToggleAspectLock } = props;
  const { crop, perspective } = item.transform;

  if (props.cropDraft) {
    return (
      <PhotoCropDraftControls
        crop={props.cropDraft}
        disabled={disabled}
        onLock={(locked) => onToggleAspectLock(locked, imgRatio)}
        onFinish={props.onFinishCrop}
        onReset={props.onResetCrop}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="flex flex-col gap-1.5">
        <SelectField
          id="editor-photo-preset"
          label="Photo preset"
          hint="Presets set frame size, Fill, and matching crop."
          value={crop.presetId}
          disabled={disabled}
          onChange={(e) => {
            const found = STANDARD_PHOTO_PRESETS.find((p) => p.id === e.target.value);
            if (found) onApplyPreset(found.id, found.widthMm, found.heightMm, imgRatio);
          }}
          options={STANDARD_PHOTO_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
        />
        {props.presetAction}
      </div>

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

      <DisclosureSection title="Advanced geometry" variant="nested" defaultOpen={false}>
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={item.transform.flipX}
              disabled={disabled}
              onClick={() => onUpdateTransform({ flipX: !item.transform.flipX })}
            >
              Flip H
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={item.transform.flipY}
              disabled={disabled}
              onClick={() => onUpdateTransform({ flipY: !item.transform.flipY })}
            >
              Flip V
            </Button>
          </div>
          <RangeField
            label="Perspective tilt"
            value={Math.round(perspective.tl.x * 100)}
            displayValue={`${Math.round(perspective.tl.x * 100)}%`}
            min={-20}
            max={20}
            disabled={disabled}
            onChange={(p) => onUpdateTransform({ perspective: perspectiveFromTiltPercent(p) })}
          />
        </div>
      </DisclosureSection>

      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        onClick={() => onUpdateTransform({ ...DEFAULT_IMAGE_TRANSFORM, crop })}
      >
        Reset image transform
      </Button>
    </div>
  );
}
