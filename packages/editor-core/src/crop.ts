import {
  DEFAULT_PERSPECTIVE_QUAD,
  type ImageTransform,
  type NormalizedCropRect,
  type PerspectiveQuad,
} from '@printdesk/contracts';

export const NINE_POINT_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'center'] as const;

export type CropHandle = (typeof NINE_POINT_HANDLES)[number];

const MIN_SPAN = 0.02;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export interface SheetRectMm {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

function applyAspectRatioConstraint(
  next: { x: number; y: number; width: number; height: number },
  orig: { x: number; y: number; width: number; height: number },
  handle: CropHandle,
  aspectRatio: number,
  deltaX: number,
  deltaY: number,
): void {
  const origRight = orig.x + orig.width;
  const origBottom = orig.y + orig.height;
  const movesLeft = handle === 'nw' || handle === 'w' || handle === 'sw';
  const movesTop = handle === 'nw' || handle === 'n' || handle === 'ne';

  if (handle === 'n' || handle === 's') {
    const maxH = movesTop ? origBottom : 1 - orig.y;
    const maxWFromH = maxH * aspectRatio;
    const clampedW = clamp(Math.min(maxWFromH, 1), MIN_SPAN, 1);
    const desiredW = clamp(next.height * aspectRatio, MIN_SPAN, clampedW);
    next.width = desiredW;
    next.height = desiredW / aspectRatio;
    next.x = clamp(orig.x + orig.width / 2 - next.width / 2, 0, 1 - next.width);
    next.y = movesTop ? origBottom - next.height : orig.y;
    return;
  }

  if (handle === 'e' || handle === 'w') {
    const maxW = movesLeft ? origRight : 1 - orig.x;
    const maxWFromH = aspectRatio;
    const clampedW = clamp(Math.min(maxW, maxWFromH), MIN_SPAN, 1);
    next.width = clamp(next.width, MIN_SPAN, clampedW);
    next.height = next.width / aspectRatio;
    next.x = movesLeft ? origRight - next.width : orig.x;
    next.y = clamp(orig.y + orig.height / 2 - next.height / 2, 0, 1 - next.height);
    return;
  }

  const maxW = movesLeft ? origRight : 1 - orig.x;
  const maxH = movesTop ? origBottom : 1 - orig.y;
  const boundedMaxW = Math.min(maxW, maxH * aspectRatio);
  const drivenW = Math.abs(deltaY) > Math.abs(deltaX) ? next.height * aspectRatio : next.width;
  next.width = clamp(drivenW, Math.min(MIN_SPAN, boundedMaxW), Math.max(MIN_SPAN, boundedMaxW));
  next.height = Math.min(maxH, next.width / aspectRatio);
  next.width = next.height * aspectRatio;
  next.x = movesLeft ? origRight - next.width : orig.x;
  next.y = movesTop ? origBottom - next.height : orig.y;
}

/**
 * Fits a crop rectangle cleanly to the requested target aspect ratio centered inside the existing crop.
 */
export function snapCropToAspectRatio(
  crop: NormalizedCropRect,
  targetAspectRatio: number,
  imageAspectRatio = 1,
): NormalizedCropRect {
  if (!(targetAspectRatio > 0) || !(imageAspectRatio > 0)) {
    return { ...crop, aspectLocked: true, targetAspectRatio };
  }
  const normRatio = targetAspectRatio / imageAspectRatio;
  let width: number;
  let height: number;
  if (crop.width / Math.max(MIN_SPAN, crop.height) > normRatio) {
    height = clamp(crop.height, MIN_SPAN, 1);
    width = height * normRatio;
    if (width > 1) {
      width = 1;
      height = width / normRatio;
    }
  } else {
    width = clamp(crop.width, MIN_SPAN, 1);
    height = width / normRatio;
    if (height > 1) {
      height = 1;
      width = height * normRatio;
    }
  }
  const x = clamp(crop.x + (crop.width - width) / 2, 0, Math.max(0, 1 - width));
  const y = clamp(crop.y + (crop.height - height) / 2, 0, Math.max(0, 1 - height));
  return {
    ...crop,
    x: Number(x.toFixed(6)),
    y: Number(y.toFixed(6)),
    width: Number(width.toFixed(6)),
    height: Number(height.toFixed(6)),
    aspectLocked: true,
    targetAspectRatio,
  };
}

/** Computes the uncropped full-image bounding rect on the sheet from a placement and its crop. */
export function computeCropFullSheetRect(item: SheetRectMm, crop: NormalizedCropRect): SheetRectMm {
  const cw = Math.max(MIN_SPAN, crop.width);
  const ch = Math.max(MIN_SPAN, crop.height);
  const widthMm = item.widthMm / cw;
  const heightMm = item.heightMm / ch;
  return {
    xMm: item.xMm - crop.x * widthMm,
    yMm: item.yMm - crop.y * heightMm,
    widthMm,
    heightMm,
  };
}

/** Projects a normalized crop rect within a full-image sheet rect back into placement mm bounds. */
export function computePlacementBoxFromCrop(
  fullRect: SheetRectMm,
  crop: NormalizedCropRect,
): SheetRectMm {
  return {
    xMm: Number((fullRect.xMm + crop.x * fullRect.widthMm).toFixed(2)),
    yMm: Number((fullRect.yMm + crop.y * fullRect.heightMm).toFixed(2)),
    widthMm: Number(Math.max(5, crop.width * fullRect.widthMm).toFixed(2)),
    heightMm: Number(Math.max(5, crop.height * fullRect.heightMm).toFixed(2)),
  };
}

/**
 * Applies nine-point freeform drag deltas with optional aspect-ratio locking.
 * Dragging the center handle moves the crop window without resizing it.
 */
export function applyNinePointCropDrag(
  crop: NormalizedCropRect,
  handle: CropHandle,
  deltaX: number,
  deltaY: number,
  imageAspectRatio = 1,
): NormalizedCropRect {
  if (handle === 'center') {
    const x = Number(clamp(crop.x + deltaX, 0, Math.max(0, 1 - crop.width)).toFixed(6));
    const y = Number(clamp(crop.y + deltaY, 0, Math.max(0, 1 - crop.height)).toFixed(6));
    return { ...crop, x, y };
  }

  let left = crop.x;
  let right = crop.x + crop.width;
  let top = crop.y;
  let bottom = crop.y + crop.height;

  const movesLeft = handle === 'nw' || handle === 'w' || handle === 'sw';
  const movesRight = handle === 'ne' || handle === 'e' || handle === 'se';
  const movesTop = handle === 'nw' || handle === 'n' || handle === 'ne';
  const movesBottom = handle === 'sw' || handle === 's' || handle === 'se';

  if (movesLeft) left = clamp(left + deltaX, 0, right - MIN_SPAN);
  if (movesRight) right = clamp(right + deltaX, left + MIN_SPAN, 1);
  if (movesTop) top = clamp(top + deltaY, 0, bottom - MIN_SPAN);
  if (movesBottom) bottom = clamp(bottom + deltaY, top + MIN_SPAN, 1);

  const box = {
    x: left,
    y: top,
    width: Math.max(MIN_SPAN, right - left),
    height: Math.max(MIN_SPAN, bottom - top),
  };

  if (crop.aspectLocked && crop.targetAspectRatio && imageAspectRatio > 0) {
    const normalizedRatio = crop.targetAspectRatio / imageAspectRatio;
    applyAspectRatioConstraint(box, crop, handle, normalizedRatio, deltaX, deltaY);
  }

  return {
    ...crop,
    x: Number(box.x.toFixed(6)),
    y: Number(box.y.toFixed(6)),
    width: Number(box.width.toFixed(6)),
    height: Number(box.height.toFixed(6)),
  };
}

/**
 * Computes proportional fit inside target dimensions without distorting image/facial proportions.
 */
export function computeProportionalFitSize(
  naturalWidth: number,
  naturalHeight: number,
  crop: NormalizedCropRect,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  const srcW = Math.max(1, naturalWidth * crop.width);
  const srcH = Math.max(1, naturalHeight * crop.height);
  const scale = Math.min(maxWidth / srcW, maxHeight / srcH);
  return {
    width: Number((srcW * scale).toFixed(2)),
    height: Number((srcH * scale).toFixed(2)),
  };
}

export function normalizePerspectiveQuad(quad: PerspectiveQuad): PerspectiveQuad {
  const norm = (v: number) => Number(clamp(v, -0.25, 1.25).toFixed(4));
  return {
    tl: { x: norm(quad.tl.x), y: norm(quad.tl.y) },
    tr: { x: norm(quad.tr.x), y: norm(quad.tr.y) },
    br: { x: norm(quad.br.x), y: norm(quad.br.y) },
    bl: { x: norm(quad.bl.x), y: norm(quad.bl.y) },
  };
}

export function isPerspectiveIdentity(quad: PerspectiveQuad): boolean {
  return (
    quad.tl.x === DEFAULT_PERSPECTIVE_QUAD.tl.x &&
    quad.tl.y === DEFAULT_PERSPECTIVE_QUAD.tl.y &&
    quad.tr.x === DEFAULT_PERSPECTIVE_QUAD.tr.x &&
    quad.tr.y === DEFAULT_PERSPECTIVE_QUAD.tr.y &&
    quad.br.x === DEFAULT_PERSPECTIVE_QUAD.br.x &&
    quad.br.y === DEFAULT_PERSPECTIVE_QUAD.br.y &&
    quad.bl.x === DEFAULT_PERSPECTIVE_QUAD.bl.x &&
    quad.bl.y === DEFAULT_PERSPECTIVE_QUAD.bl.y
  );
}

export function clampImageTransform(transform: ImageTransform): ImageTransform {
  return {
    ...transform,
    rotationDeg: clamp(transform.rotationDeg, -180, 180),
    zoom: clamp(transform.zoom, 1, 8),
    panX: clamp(transform.panX, -1, 1),
    panY: clamp(transform.panY, -1, 1),
    perspective: normalizePerspectiveQuad(transform.perspective),
  };
}
