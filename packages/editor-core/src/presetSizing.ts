import {
  rotateSheetVector,
  type ImageFitMode,
  type ImageTransform,
  type NormalizedCropRect,
} from '@printdesk/contracts';
import type { SheetRectMm } from './crop.js';
import {
  buildCenteredSheetRect,
  computeCroppedSourceAspect,
  computePlacementImageGeometry,
} from './imageFit.js';

export type PresetFitStrategy = 'fit_proportional' | 'crop_to_preset';

/**
 * Computes preset sizing without silently cropping or stretching.
 * Distinguishes target preset dimensions from actual proportional image dimensions when ratios differ.
 */
export function computePresetImageSizing(input: {
  currentRect: SheetRectMm;
  naturalWidth: number;
  naturalHeight: number;
  crop: NormalizedCropRect;
  presetId: string;
  presetWidthMm: number;
  presetHeightMm: number;
  strategy?: PresetFitStrategy;
}): {
  rect: SheetRectMm;
  crop: NormalizedCropRect;
  aspectMatches: boolean;
  targetWidthMm: number;
  targetHeightMm: number;
} {
  const imageAspect = Math.max(1, input.naturalWidth) / Math.max(1, input.naturalHeight);
  const croppedAspect = computeCroppedSourceAspect(
    input.naturalWidth,
    input.naturalHeight,
    input.crop,
  );
  const presetAspect = input.presetWidthMm / Math.max(1, input.presetHeightMm);
  const aspectMatches =
    Math.abs(croppedAspect - presetAspect) / Math.max(croppedAspect, presetAspect) < 0.01;
  const strategy = input.strategy ?? 'crop_to_preset';

  let widthMm: number;
  let heightMm: number;
  let nextCrop: NormalizedCropRect;

  if (strategy === 'crop_to_preset') {
    widthMm = Number(input.presetWidthMm.toFixed(2));
    heightMm = Number(input.presetHeightMm.toFixed(2));
    nextCrop = {
      ...input.crop,
      presetId: input.presetId,
      aspectLocked: true,
      targetAspectRatio: presetAspect,
    };
    if (!aspectMatches) {
      const normRatio = presetAspect / imageAspect;
      const preserveManualRegion =
        input.crop.presetId === 'freeform' &&
        (input.crop.width < 0.999 || input.crop.height < 0.999);
      const boundW = preserveManualRegion ? input.crop.width : 1;
      const boundH = preserveManualRegion ? input.crop.height : 1;
      let cw = boundW;
      let ch = cw / normRatio;
      if (ch > boundH) {
        ch = boundH;
        cw = ch * normRatio;
      }
      cw = Math.min(1, Math.max(0.02, cw));
      ch = Math.min(1, Math.max(0.02, ch));
      const cx = input.crop.x + input.crop.width / 2;
      const cy = input.crop.y + input.crop.height / 2;
      const minX = preserveManualRegion ? input.crop.x : 0;
      const maxX = preserveManualRegion ? input.crop.x + input.crop.width - cw : 1 - cw;
      const minY = preserveManualRegion ? input.crop.y : 0;
      const maxY = preserveManualRegion ? input.crop.y + input.crop.height - ch : 1 - ch;
      nextCrop = {
        ...nextCrop,
        x: Number(Math.min(maxX, Math.max(minX, cx - cw / 2)).toFixed(6)),
        y: Number(Math.min(maxY, Math.max(minY, cy - ch / 2)).toFixed(6)),
        width: Number(cw.toFixed(6)),
        height: Number(ch.toFixed(6)),
      };
    }
  } else {
    if (croppedAspect >= presetAspect) {
      widthMm = Number(input.presetWidthMm.toFixed(2));
      heightMm = Number(Math.max(5, widthMm / croppedAspect).toFixed(2));
    } else {
      heightMm = Number(input.presetHeightMm.toFixed(2));
      widthMm = Number(Math.max(5, heightMm * croppedAspect).toFixed(2));
    }
    nextCrop = {
      ...input.crop,
      presetId: input.presetId,
      aspectLocked: false,
      targetAspectRatio: null,
    };
  }

  return {
    rect: buildCenteredSheetRect(
      input.currentRect.xMm + input.currentRect.widthMm / 2,
      input.currentRect.yMm + input.currentRect.heightMm / 2,
      widthMm,
      heightMm,
    ),
    crop: nextCrop,
    aspectMatches,
    targetWidthMm: input.presetWidthMm,
    targetHeightMm: input.presetHeightMm,
  };
}

/**
 * Normalizes legacy container-based placements into exact image-first bounds without changing visual output.
 */
export function normalizeLegacyPlacement<
  T extends {
    xMm: number;
    yMm: number;
    widthMm: number;
    heightMm: number;
    imageFit?: ImageFitMode | undefined;
    resizeAspectLocked?: boolean | undefined;
    transform: ImageTransform;
  },
>(item: T, naturalWidth: number, naturalHeight: number): T {
  const { transform } = item;
  const { crop, zoom, panX, panY, rotationDeg } = transform;
  const mode = item.imageFit ?? (crop.aspectLocked ? 'fill' : 'fit');
  const croppedAspect = computeCroppedSourceAspect(naturalWidth, naturalHeight, crop);
  const frameAspect = item.widthMm / Math.max(0.01, item.heightMm);
  const ratioMatched =
    Math.abs(frameAspect - croppedAspect) / Math.max(frameAspect, croppedAspect) < 0.005;

  if (ratioMatched && zoom === 1 && panX === 0 && panY === 0) {
    return item.imageFit === undefined && item.resizeAspectLocked === true
      ? item
      : { ...item, imageFit: undefined, resizeAspectLocked: true };
  }
  if (mode === 'fill' && Math.abs(rotationDeg) > 1e-3) {
    return item;
  }

  const fit = computePlacementImageGeometry(
    { width: naturalWidth, height: naturalHeight },
    { width: item.widthMm, height: item.heightMm },
    mode,
    transform,
  );
  const left = fit.centerX - fit.width / 2;
  const top = fit.centerY - fit.height / 2;
  const visLeft = Math.max(0, left);
  const visTop = Math.max(0, top);
  const visRight = Math.min(item.widthMm, left + fit.width);
  const visBottom = Math.min(item.heightMm, top + fit.height);
  if (visRight - visLeft < 1 || visBottom - visTop < 1) return item;

  const u0 = (visLeft - left) / fit.width;
  const u1 = (visRight - left) / fit.width;
  const v0 = (visTop - top) / fit.height;
  const v1 = (visBottom - top) / fit.height;
  const nextWidth = Number((visRight - visLeft).toFixed(2));
  const nextHeight = Number((visBottom - visTop).toFixed(2));
  const localDx = (visLeft + visRight) / 2 - item.widthMm / 2;
  const localDy = (visTop + visBottom) / 2 - item.heightMm / 2;
  const offset = rotateSheetVector(localDx, localDy, rotationDeg);
  const nextCx = item.xMm + item.widthMm / 2 + offset.x;
  const nextCy = item.yMm + item.heightMm / 2 + offset.y;

  return {
    ...item,
    xMm: Number((nextCx - nextWidth / 2).toFixed(2)),
    yMm: Number((nextCy - nextHeight / 2).toFixed(2)),
    widthMm: Math.max(5, nextWidth),
    heightMm: Math.max(5, nextHeight),
    imageFit: undefined,
    resizeAspectLocked: true,
    transform: {
      ...transform,
      zoom: 1,
      panX: 0,
      panY: 0,
      crop: {
        ...crop,
        x: Number((crop.x + u0 * crop.width).toFixed(6)),
        y: Number((crop.y + v0 * crop.height).toFixed(6)),
        width: Number(Math.max(0.02, (u1 - u0) * crop.width).toFixed(6)),
        height: Number(Math.max(0.02, (v1 - v0) * crop.height).toFixed(6)),
      },
    },
  };
}
