import {
  DEFAULT_BACKGROUND_SPEC,
  isPassportPhotoPreset,
  STANDARD_PHOTO_PRESETS,
  type BackgroundReplacementSpec,
  type LayoutPlacement,
  type MaskBrushStroke,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import {
  clampImageTransform,
  computePassportFaceAlignment,
  summarizeSegmentationMaskQuality,
  type NormalizedFaceDetection,
} from '@printdesk/editor-core';
import { clampPlacementToSheet } from '@printdesk/print-engine';
import type { AiTaskOptions } from './aiTaskState';
import type { EditorImageResourcePool, LoadedEditorSourceAsset } from './imageResourcePool';

/** Computes passport-aligned crop/rotation/preset updates cleanly for one placement. */
export function resolvePassportAlignedPlacement(input: {
  faces: readonly NormalizedFaceDetection[];
  imageWidth: number;
  imageHeight: number;
  active: LayoutPlacement;
  canvasSpec: SheetCanvasSpec;
  faceIndex?: number;
}): {
  advisory: string | null;
  facesCount: number;
  apply: (item: LayoutPlacement) => LayoutPlacement;
} | null {
  const currentPresetId = input.active.transform.crop.presetId;
  const presetId = isPassportPhotoPreset(currentPresetId) ? currentPresetId : 'passport_35x45';
  const preset = STANDARD_PHOTO_PRESETS.find((p) => p.id === presetId);
  const targetW = preset?.widthMm ?? input.active.widthMm;
  const targetH = preset?.heightMm ?? input.active.heightMm;
  const suggestion = computePassportFaceAlignment({
    faces: input.faces,
    imageWidth: input.imageWidth,
    imageHeight: input.imageHeight,
    targetWidthMm: targetW,
    targetHeightMm: targetH,
    presetId,
    ...(input.faceIndex !== undefined ? { faceIndex: input.faceIndex } : {}),
  });
  if (!suggestion) return null;
  const baseQuarterTurn = Math.round(input.active.transform.rotationDeg / 90) * 90;
  const rawRot = baseQuarterTurn + suggestion.rotationDeg;
  const rotationDeg = rawRot > 180 ? rawRot - 360 : rawRot < -180 ? rawRot + 360 : rawRot;
  return {
    advisory: suggestion.advisory,
    facesCount: suggestion.facesCount,
    apply: (item) =>
      clampPlacementToSheet(
        {
          ...item,
          widthMm: targetW,
          heightMm: targetH,
          imageFit: undefined,
          resizeAspectLocked: true,
          transform: clampImageTransform({
            ...item.transform,
            crop: suggestion.crop,
            rotationDeg,
            zoom: 1,
            panX: 0,
            panY: 0,
          }),
        },
        input.canvasSpec,
      ),
  };
}

export function mergePlacementBackground(
  item: LayoutPlacement,
  patch: Partial<BackgroundReplacementSpec>,
): LayoutPlacement {
  return { ...item, background: { ...(item.background ?? DEFAULT_BACKGROUND_SPEC), ...patch } };
}

export function appendPlacementBrushStroke(
  item: LayoutPlacement,
  stroke: MaskBrushStroke,
): LayoutPlacement {
  const bg = item.background ?? DEFAULT_BACKGROUND_SPEC;
  return { ...item, background: { ...bg, brushStrokes: [...bg.brushStrokes.slice(-63), stroke] } };
}

export async function runPassportFaceAlignTask(input: {
  active: LayoutPlacement;
  asset: LoadedEditorSourceAsset;
  canvasSpec: SheetCanvasSpec;
  pool: EditorImageResourcePool;
  options: AiTaskOptions;
}): Promise<{ notice: string; apply?: (item: LayoutPlacement) => LayoutPlacement }> {
  const faces = await input.pool.detectFacesForAsset(input.asset.file.assetId, input.options);
  if (input.options.signal?.aborted) return { notice: '' };
  const aligned = resolvePassportAlignedPlacement({
    faces,
    imageWidth: input.asset.naturalWidth,
    imageHeight: input.asset.naturalHeight,
    active: input.active,
    canvasSpec: input.canvasSpec,
  });
  if (!aligned) {
    return { notice: 'No face detected. Adjust the nine-point crop handles manually.' };
  }
  return {
    notice: aligned.advisory ?? 'Passport face alignment applied.',
    apply: aligned.apply,
  };
}

export async function runBackgroundRemovalTask(input: {
  assetIds: string[];
  pool: EditorImageResourcePool;
  options: AiTaskOptions;
}): Promise<string> {
  let usable = true;
  for (const assetId of input.assetIds) {
    const mask = await input.pool.ensureSegmentationMask(assetId, input.options);
    usable &&= summarizeSegmentationMaskQuality(mask).usable;
  }
  return usable
    ? 'Background removed locally. Use the brush or sliders to refine edges.'
    : 'Subject edges may need manual brush refinement.';
}
