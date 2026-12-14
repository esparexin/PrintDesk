import {
  rotateSheetVector,
  type ImageFitMode,
  type ImageTransform,
  type NormalizedCropRect,
} from '@printdesk/contracts';
import type { SheetRectMm } from './crop.js';

type Size = { width: number; height: number };

export function computeImageFitSize(
  source: Size,
  frame: Size,
  mode: ImageFitMode,
  rotationDeg = 0,
): Size {
  const angle = (rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  // Fill must cover the frame projected onto both image axes.
  const scale =
    mode === 'fill'
      ? Math.max(
          (frame.width * cos + frame.height * sin) / source.width,
          (frame.width * sin + frame.height * cos) / source.height,
        )
      : Math.min(
          frame.width / (source.width * cos + source.height * sin),
          frame.height / (source.width * sin + source.height * cos),
        );
  return { width: source.width * scale, height: source.height * scale };
}

export function computePlacementImageGeometry(
  source: Size,
  frame: Size,
  mode: ImageFitMode,
  transform: ImageTransform,
) {
  const { crop, zoom, rotationDeg, panX, panY } = transform;
  const fit = computeImageFitSize(
    { width: source.width * crop.width, height: source.height * crop.height },
    frame,
    mode,
    mode === 'fill' ? rotationDeg : 0,
  );
  return {
    width: fit.width * zoom,
    height: fit.height * zoom,
    centerX: (frame.width * (1 + panX)) / 2,
    centerY: (frame.height * (1 + panY)) / 2,
    rotationDeg,
  };
}

export function fitSourceToSheet(
  imageAspect: number,
  widthMm: number,
  heightMm: number,
): SheetRectMm {
  const size = computeImageFitSize(
    { width: imageAspect, height: 1 },
    { width: widthMm, height: heightMm },
    'fit',
  );
  return {
    xMm: (widthMm - size.width) / 2,
    yMm: (heightMm - size.height) / 2,
    widthMm: size.width,
    heightMm: size.height,
  };
}

/**
 * Updates an unrotated local placement rect proportionally when a freeform source crop is applied,
 * preserving pixel-to-mm scale and keeping uncropped pixels anchored in rotated paper space.
 */
export function applyCropToPlacementRect(
  rect: SheetRectMm,
  prevCrop: NormalizedCropRect,
  nextCrop: NormalizedCropRect,
  options: { rotationDeg?: number; flipX?: boolean; flipY?: boolean } = {},
): SheetRectMm {
  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  const prevW = Math.max(0.02, prevCrop.width);
  const prevH = Math.max(0.02, prevCrop.height);
  const widthMm = clamp(Number(((rect.widthMm * nextCrop.width) / prevW).toFixed(2)), 5, 1000);
  const heightMm = clamp(Number(((rect.heightMm * nextCrop.height) / prevH).toFixed(2)), 5, 1000);

  const fullW = rect.widthMm / prevW;
  const fullH = rect.heightMm / prevH;
  const localDx =
    (nextCrop.x + nextCrop.width / 2 - (prevCrop.x + prevCrop.width / 2)) *
    fullW *
    (options.flipX ? -1 : 1);
  const localDy =
    (nextCrop.y + nextCrop.height / 2 - (prevCrop.y + prevCrop.height / 2)) *
    fullH *
    (options.flipY ? -1 : 1);

  const delta = rotateSheetVector(localDx, localDy, options.rotationDeg ?? 0);
  const newCx = rect.xMm + rect.widthMm / 2 + delta.x;
  const newCy = rect.yMm + rect.heightMm / 2 + delta.y;

  return buildCenteredSheetRect(newCx, newCy, widthMm, heightMm);
}

export function buildCenteredSheetRect(
  cx: number,
  cy: number,
  widthMm: number,
  heightMm: number,
  decimals = 2,
): SheetRectMm {
  const clampCoord = (v: number) => Number(Math.min(1500, Math.max(-500, v)).toFixed(decimals));
  return {
    xMm: clampCoord(cx - widthMm / 2),
    yMm: clampCoord(cy - heightMm / 2),
    widthMm: Number(widthMm.toFixed(decimals)),
    heightMm: Number(heightMm.toFixed(decimals)),
  };
}

export function computeCroppedSourceAspect(
  naturalWidth: number,
  naturalHeight: number,
  crop: Pick<NormalizedCropRect, 'width' | 'height'>,
): number {
  const w = Math.max(1, naturalWidth) * Math.max(0.02, crop.width);
  const h = Math.max(1, naturalHeight) * Math.max(0.02, crop.height);
  return w / h;
}

/** Resizes an image placement proportionally from one entered axis while keeping center anchored. */
export function computeProportionalImageSize(
  rect: SheetRectMm,
  axis: 'widthMm' | 'heightMm',
  valueMm: number,
  aspectRatio: number,
  maxMm = 1000,
): SheetRectMm {
  const safeRatio = Math.max(0.05, Math.min(20, aspectRatio));
  const minMm = 5;
  const minW = Math.max(minMm, minMm * safeRatio);
  const maxW = Math.min(maxMm, maxMm * safeRatio);
  const desiredW = axis === 'widthMm' ? valueMm : valueMm * safeRatio;
  const widthMm = Number(Math.min(maxW, Math.max(minW, desiredW)).toFixed(2));
  const heightMm = Number((widthMm / safeRatio).toFixed(2));
  return buildCenteredSheetRect(
    rect.xMm + rect.widthMm / 2,
    rect.yMm + rect.heightMm / 2,
    widthMm,
    heightMm,
  );
}

/** Projects a sheet-space mm drag vector into normalized [0..1] source crop space under rotation and flips. */
export function projectSheetDeltaToCropSpace(
  dxMm: number,
  dyMm: number,
  fullSourceWidthMm: number,
  fullSourceHeightMm: number,
  options: { rotationDeg?: number; flipX?: boolean; flipY?: boolean } = {},
): { deltaX: number; deltaY: number } {
  const local = rotateSheetVector(dxMm, dyMm, -(options.rotationDeg ?? 0));
  return {
    deltaX: (local.x * (options.flipX ? -1 : 1)) / Math.max(1e-3, fullSourceWidthMm),
    deltaY: (local.y * (options.flipY ? -1 : 1)) / Math.max(1e-3, fullSourceHeightMm),
  };
}

/** Computes the unrotated full-source sheet rect aligned behind an active rotated cropped placement. */
export function computeInlineCropFullSourceRect(
  rect: SheetRectMm,
  crop: NormalizedCropRect,
  options: { rotationDeg?: number; flipX?: boolean; flipY?: boolean } = {},
): SheetRectMm {
  const cropW = Math.max(0.02, crop.width);
  const cropH = Math.max(0.02, crop.height);
  const fullW = rect.widthMm / cropW;
  const fullH = rect.heightMm / cropH;
  const localDx = (crop.x + cropW / 2 - 0.5) * fullW * (options.flipX ? -1 : 1);
  const localDy = (crop.y + cropH / 2 - 0.5) * fullH * (options.flipY ? -1 : 1);
  const offset = rotateSheetVector(localDx, localDy, options.rotationDeg ?? 0);
  return buildCenteredSheetRect(
    rect.xMm + rect.widthMm / 2 - offset.x,
    rect.yMm + rect.heightMm / 2 - offset.y,
    fullW,
    fullH,
    4,
  );
}
