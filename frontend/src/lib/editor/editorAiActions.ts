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
  filterSortedValidFaces,
  summarizeSegmentationMaskQuality,
  type NormalizedFaceDetection,
} from '@printdesk/editor-core';
import { clampPlacementToSheet } from '@printdesk/print-engine';
import { AiTaskError, type AiTaskOptions, type AiTaskPhase } from './aiTaskState';
import type { EditorImageResourcePool, LoadedEditorSourceAsset } from './imageResourcePool';

export type AiToolAction = 'face' | 'solid' | 'transparent';
export type AiToolFeedback =
  | { phase: AiTaskPhase; action: AiToolAction }
  | { phase: 'failed'; action: AiToolAction; message: string; itemId: string; retryable: boolean };

export function toAiFailureFeedback(err: unknown, action: AiToolAction, itemId: string) {
  const failure = err instanceof AiTaskError ? err : new AiTaskError('processing-failed');
  return {
    phase: 'failed' as const,
    action,
    message: failure.message,
    itemId,
    retryable: failure.failure !== 'unsupported',
  };
}

export type PassportAlignResolution =
  | { status: 'none'; notice: string }
  | { status: 'multiple'; faces: readonly NormalizedFaceDetection[]; notice: string }
  | {
      status: 'aligned';
      advisory: string | null;
      notice: string;
      apply: (item: LayoutPlacement) => LayoutPlacement;
    };

/** Computes passport-aligned crop/rotation/preset updates without silently picking from multiple faces. */
export function resolvePassportAlignedPlacement(input: {
  faces: readonly NormalizedFaceDetection[];
  imageWidth: number;
  imageHeight: number;
  active: LayoutPlacement;
  canvasSpec: SheetCanvasSpec;
  faceIndex?: number;
}): PassportAlignResolution {
  const validFaces = filterSortedValidFaces(input.faces, 'x');

  if (validFaces.length === 0) {
    return { status: 'none', notice: 'No face detected. Adjust the crop handles manually.' };
  }
  if (validFaces.length > 1 && input.faceIndex === undefined) {
    return {
      status: 'multiple',
      faces: validFaces,
      notice: `${validFaces.length} faces detected. Select which person to align or crop manually.`,
    };
  }

  const chosen = validFaces[input.faceIndex ?? 0];
  if (!chosen) {
    return { status: 'none', notice: 'No face detected. Adjust the crop handles manually.' };
  }

  const currentPresetId = input.active.transform.crop.presetId;
  const presetId = isPassportPhotoPreset(currentPresetId) ? currentPresetId : 'passport_35x45';
  const preset = STANDARD_PHOTO_PRESETS.find((p) => p.id === presetId);
  const targetW = preset?.widthMm ?? input.active.widthMm;
  const targetH = preset?.heightMm ?? input.active.heightMm;
  const baseQuarterTurn = Math.round(input.active.transform.rotationDeg / 90) * 90;
  const oddQuarterTurn = Math.abs(baseQuarterTurn % 180) === 90;

  const suggestion = computePassportFaceAlignment({
    faces: [chosen],
    imageWidth: input.imageWidth,
    imageHeight: input.imageHeight,
    targetWidthMm: oddQuarterTurn ? targetH : targetW,
    targetHeightMm: oddQuarterTurn ? targetW : targetH,
    presetId,
  });
  if (!suggestion) {
    return { status: 'none', notice: 'No face detected. Adjust the crop handles manually.' };
  }

  const flipSign =
    Boolean(input.active.transform.flipX) !== Boolean(input.active.transform.flipY) ? -1 : 1;
  const rawRot = baseQuarterTurn + flipSign * suggestion.rotationDeg;
  const rotationDeg = rawRot > 180 ? rawRot - 360 : rawRot < -180 ? rawRot + 360 : rawRot;
  return {
    status: 'aligned',
    advisory: suggestion.advisory,
    notice: suggestion.advisory ?? `Aligned to ${suggestion.standardName}.`,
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
}): Promise<PassportAlignResolution> {
  const faces = await input.pool.detectFacesForAsset(input.asset.file.assetId, input.options);
  if (input.options.signal?.aborted) return { status: 'none', notice: '' };
  return resolvePassportAlignedPlacement({
    faces,
    imageWidth: input.asset.naturalWidth,
    imageHeight: input.asset.naturalHeight,
    active: input.active,
    canvasSpec: input.canvasSpec,
  });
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

export async function runEditorAiToolAction(input: {
  action: AiToolAction;
  active: LayoutPlacement;
  selectedItems: readonly LayoutPlacement[];
  asset: LoadedEditorSourceAsset;
  canvasSpec: SheetCanvasSpec;
  pool: EditorImageResourcePool;
  options: AiTaskOptions;
  onApply: (ids: readonly string[], updater: (item: LayoutPlacement) => LayoutPlacement) => void;
  onPendingFaces: (faces: readonly NormalizedFaceDetection[] | null) => void;
  onNotice: (message: string) => void;
}): Promise<void> {
  if (input.action === 'face') {
    const res = await runPassportFaceAlignTask({
      active: input.active,
      asset: input.asset,
      canvasSpec: input.canvasSpec,
      pool: input.pool,
      options: input.options,
    });
    input.options.signal?.throwIfAborted();
    if (res.status === 'aligned') {
      input.onPendingFaces(null);
      input.onApply([input.active.id], res.apply);
    } else {
      input.onPendingFaces(res.status === 'multiple' ? res.faces : null);
    }
    input.onNotice(res.notice);
    return;
  }
  const items = input.selectedItems.length ? input.selectedItems : [input.active];
  const notice = await runBackgroundRemovalTask({
    assetIds: [...new Set(items.map((i) => i.assetId))],
    pool: input.pool,
    options: input.options,
  });
  input.options.signal?.throwIfAborted();
  input.onApply(
    items.map((i) => i.id),
    (item) =>
      mergePlacementBackground(item, {
        mode: input.action === 'transparent' ? 'transparent' : 'solid',
      }),
  );
  input.onNotice(notice);
}

export function applySelectedPassportFace(input: {
  active: LayoutPlacement;
  asset: LoadedEditorSourceAsset;
  faces: readonly NormalizedFaceDetection[];
  faceIndex: number;
  canvasSpec: SheetCanvasSpec;
}): PassportAlignResolution {
  return resolvePassportAlignedPlacement({
    faces: input.faces,
    imageWidth: input.asset.naturalWidth,
    imageHeight: input.asset.naturalHeight,
    active: input.active,
    canvasSpec: input.canvasSpec,
    faceIndex: input.faceIndex,
  });
}
