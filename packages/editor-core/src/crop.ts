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

function applyAspectRatioConstraint(
  next: { x: number; y: number; width: number; height: number },
  anchorRight: boolean,
  anchorBottom: boolean,
  handle: CropHandle,
  aspectRatio: number,
): void {
  const isVerticalEdge = handle === 'n' || handle === 's';
  if (isVerticalEdge) {
    next.width = next.height * aspectRatio;
  } else {
    next.height = next.width / aspectRatio;
  }

  if (next.x + next.width > 1) {
    const maxW = 1 - next.x;
    next.width = Math.max(MIN_SPAN, maxW);
    next.height = next.width / aspectRatio;
  }
  if (next.y + next.height > 1) {
    const maxH = 1 - next.y;
    next.height = Math.max(MIN_SPAN, maxH);
    next.width = next.height * aspectRatio;
  }
  if (anchorRight) next.x = clamp(next.x, 0, 1 - next.width);
  if (anchorBottom) next.y = clamp(next.y, 0, 1 - next.height);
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
    applyAspectRatioConstraint(box, movesLeft, movesTop, handle, normalizedRatio);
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
