import {
  getRotatedRectMetrics,
  type LayoutPlacement,
  type NormalizedCropRect,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import type { SheetRectMm } from './crop.js';
import {
  buildCenteredSheetRect,
  computeCroppedSourceAspect,
  computeImageFitSize,
} from './imageFit.js';

export type SheetAlignmentAction =
  | 'left'
  | 'center-x'
  | 'right'
  | 'top'
  | 'center-y'
  | 'bottom'
  | 'center';

/**
 * Computes physical sheet dimensions that fit a photo onto the paper while preserving
 * its cropped aspect ratio and rotation without cropping or distortion.
 */
export function computeFitToPaperPlacementRect(input: {
  currentRect: SheetRectMm;
  naturalWidth?: number | undefined;
  naturalHeight?: number | undefined;
  crop: NormalizedCropRect;
  rotationDeg?: number | undefined;
  canvasSpec: Pick<SheetCanvasSpec, 'widthMm' | 'heightMm'>;
}): SheetRectMm {
  const aspect =
    input.naturalWidth && input.naturalHeight
      ? computeCroppedSourceAspect(input.naturalWidth, input.naturalHeight, input.crop)
      : input.currentRect.widthMm / Math.max(5, input.currentRect.heightMm);
  const fitted = computeImageFitSize(
    { width: aspect, height: 1 },
    { width: input.canvasSpec.widthMm, height: input.canvasSpec.heightMm },
    'fit',
    input.rotationDeg ?? 0,
  );
  return buildCenteredSheetRect(
    input.canvasSpec.widthMm / 2,
    input.canvasSpec.heightMm / 2,
    Math.max(5, fitted.width),
    Math.max(5, fitted.height),
  );
}

/**
 * Aligns selected placements (as a unified bounding box) to the sheet edges or center.
 */
export function alignPlacementsToSheet(
  items: readonly LayoutPlacement[],
  selectedIds: readonly string[],
  canvasSpec: Pick<SheetCanvasSpec, 'widthMm' | 'heightMm'>,
  alignment: SheetAlignmentAction,
): LayoutPlacement[] {
  const selectedSet = new Set(selectedIds);
  const selected = items.filter((item) => selectedSet.has(item.id));
  if (selected.length === 0) return [...items];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of selected) {
    const { aabb } = getRotatedRectMetrics(item, item.transform.rotationDeg);
    minX = Math.min(minX, aabb.minX);
    minY = Math.min(minY, aabb.minY);
    maxX = Math.max(maxX, aabb.maxX);
    maxY = Math.max(maxY, aabb.maxY);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  let dx = 0;
  let dy = 0;
  if (alignment === 'left') dx = -minX;
  else if (alignment === 'center-x' || alignment === 'center') dx = canvasSpec.widthMm / 2 - cx;
  else if (alignment === 'right') dx = canvasSpec.widthMm - maxX;

  if (alignment === 'top') dy = -minY;
  else if (alignment === 'center-y' || alignment === 'center') dy = canvasSpec.heightMm / 2 - cy;
  else if (alignment === 'bottom') dy = canvasSpec.heightMm - maxY;

  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return [...items];
  const clampCoord = (v: number) => Number(Math.min(1500, Math.max(-500, v)).toFixed(2));
  return items.map((item) =>
    selectedSet.has(item.id)
      ? { ...item, xMm: clampCoord(item.xMm + dx), yMm: clampCoord(item.yMm + dy) }
      : item,
  );
}
