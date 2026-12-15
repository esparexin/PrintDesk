'use client';

import {
  DEFAULT_IMAGE_TRANSFORM,
  PHOTO_FRAME_MM_SCHEMA,
  type ImageTransform,
  type LayoutPlacement,
  type NormalizedCropRect,
} from '@printdesk/contracts';
import type { NormalizedFaceDetection, PresetFitStrategy } from '@printdesk/editor-core';
import { perspectiveFromTiltPercent } from '../../lib/editor/editorStateActions';
import { Button } from '../ui/Button';
import { DisclosureSection } from '../ui/DisclosureSection';
import { RangeField } from '../ui/RangeField';
import { PhotoCropDraftControls } from './PhotoCropDraftControls';
import { PhotoPresetSizeControls } from './PhotoPresetSizeControls';
import { PhotoRotationControl } from './PhotoRotationControl';
import { PhysicalDimensionInputs } from './PhysicalDimensionInputs';

export interface PhotoEditorCropPanelProps {
  item: LayoutPlacement;
  imgRatio: number;
  disabled: boolean;
  onUpdateTransform: (patch: Partial<ImageTransform>, asGesture?: boolean) => void;
  onGestureChange?: ((active: boolean) => void) | undefined;
  onApplyPreset: (
    presetId: string,
    widthMm: number | null,
    heightMm: number | null,
    imgRatio: number,
    strategy?: PresetFitStrategy,
  ) => void;
  onToggleAspectLock: (locked: boolean, imgRatio: number) => void;
  cropping?: boolean | undefined;
  cropPreview?: NormalizedCropRect | undefined;
  onStartCrop: () => void;
  onDoneCrop: () => void;
  onResetCrop: () => void;
  onResizePhysical: (axis: 'widthMm' | 'heightMm', mm: number) => void;
  pendingPassportFaces?: readonly NormalizedFaceDetection[] | null | undefined;
  onAlignPassport: () => void;
  onSelectPassportFace: (index: number) => void;
  onCancelPassportFace: () => void;
}

/** Contextual preset sizes, inline cropping trigger, millimeter sizing, and transforms. */
export function PhotoEditorCropPanel(props: PhotoEditorCropPanelProps) {
  const { item, imgRatio, disabled, onUpdateTransform, onApplyPreset, onToggleAspectLock } = props;
  const { crop, perspective } = item.transform;

  return (
    <div className="flex flex-col gap-3 text-xs">
      <PhotoPresetSizeControls
        item={item}
        imgRatio={imgRatio}
        disabled={disabled}
        onApplyPreset={onApplyPreset}
        pendingFaces={props.pendingPassportFaces}
        onAlignPassport={props.onAlignPassport}
        onSelectFace={props.onSelectPassportFace}
        onCancelFace={props.onCancelPassportFace}
      />

      {props.cropping ? (
        <PhotoCropDraftControls
          crop={props.cropPreview ?? crop}
          disabled={disabled}
          onLock={(locked) => onToggleAspectLock(locked, imgRatio)}
          onReset={props.onResetCrop}
          onDone={props.onDoneCrop}
        />
      ) : (
        <Button variant="secondary" size="sm" disabled={disabled} onClick={props.onStartCrop}>
          Crop photo
        </Button>
      )}

      <PhysicalDimensionInputs
        widthMm={item.widthMm}
        heightMm={item.heightMm}
        schema={PHOTO_FRAME_MM_SCHEMA}
        disabled={disabled}
        onChange={props.onResizePhysical}
      />

      <PhotoRotationControl
        value={item.transform.rotationDeg}
        disabled={disabled}
        onChange={(rotationDeg, asGesture) => onUpdateTransform({ rotationDeg }, asGesture)}
        onGestureChange={props.onGestureChange}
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
