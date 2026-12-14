import type { ImageFitMode, ImageTransform, NormalizedCropRect } from '@printdesk/contracts';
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

  const rad = ((options.rotationDeg ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dcx = localDx * cos - localDy * sin;
  const dcy = localDx * sin + localDy * cos;
  const newCx = rect.xMm + rect.widthMm / 2 + dcx;
  const newCy = rect.yMm + rect.heightMm / 2 + dcy;

  return {
    xMm: clamp(Number((newCx - widthMm / 2).toFixed(2)), -500, 1500),
    yMm: clamp(Number((newCy - heightMm / 2).toFixed(2)), -500, 1500),
    widthMm,
    heightMm,
  };
}
