import type { ImageFitMode, ImageTransform } from '@printdesk/contracts';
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
    rotationDeg,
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
