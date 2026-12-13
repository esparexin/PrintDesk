import {
  DEFAULT_BACKGROUND_SPEC,
  type BackgroundReplacementSpec,
  type LayoutPlacement,
  type MaskBrushStroke,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { summarizeSegmentationMaskQuality } from '@printdesk/editor-core';
import { resolvePassportAlignedPlacement } from './editorDocHelpers';
import type { EditorImageResourcePool, LoadedEditorSourceAsset } from './imageResourcePool';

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
  signal: AbortSignal;
}): Promise<{ notice: string; apply?: (item: LayoutPlacement) => LayoutPlacement }> {
  const faces = await input.pool.detectFacesForAsset(input.asset.file.assetId, input.signal);
  if (input.signal.aborted) return { notice: '' };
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
  active: LayoutPlacement;
  asset: LoadedEditorSourceAsset;
  pool: EditorImageResourcePool;
  signal: AbortSignal;
}): Promise<{ notice: string; fillColor: string }> {
  const mask = await input.pool.ensureSegmentationMask(input.asset.file.assetId, input.signal);
  const summary = summarizeSegmentationMaskQuality(mask);
  return {
    fillColor: input.active.background?.fillColor ?? '#ffffff',
    notice: summary.usable
      ? 'Background removed locally. Use the brush or sliders to refine edges.'
      : 'Subject edges may need manual brush refinement.',
  };
}
