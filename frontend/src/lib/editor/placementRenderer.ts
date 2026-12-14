import {
  DEFAULT_IMAGE_TRANSFORM,
  EDITOR_RESOURCE_LIMITS,
  type ImageTransform,
  type LayoutPlacement,
} from '@printdesk/contracts';
import {
  computePlacementImageGeometry,
  isPerspectiveIdentity,
  type SheetRectMm,
} from '@printdesk/editor-core';
import { computeWorkingImageDimensions } from '@printdesk/print-engine';
import type { AdjustmentWorkerPool } from './adjustmentWorkerClient';
import type { LoadedEditorSourceAsset } from './imageResourcePool';
import { drawPerspectiveWarpedCanvas, hasToneChanges } from './perspectiveWarp';

export const releaseCanvas = (c: HTMLCanvasElement) => {
  c.width = 0;
  c.height = 0;
};

/** Decodes at most one bounded export bitmap per source asset and stores it in the export cache. */
export async function acquireExportBitmap(
  asset: LoadedEditorSourceAsset,
  cache: Map<string, ImageBitmap>,
): Promise<ImageBitmap> {
  const cached = cache.get(asset.file.assetId);
  if (cached) return cached;
  const bounded = computeWorkingImageDimensions(asset.naturalWidth, asset.naturalHeight, {
    maxEdgePx: EDITOR_RESOURCE_LIMITS.maxExportBitmapEdgePx,
    maxPixels: EDITOR_RESOURCE_LIMITS.maxWorkingImagePixels,
  });
  const needsResize = bounded.width < asset.naturalWidth || bounded.height < asset.naturalHeight;
  const bitmap = needsResize
    ? await createImageBitmap(asset.blob, {
        resizeWidth: bounded.width,
        resizeHeight: bounded.height,
        resizeQuality: 'high',
      }).catch(() => createImageBitmap(asset.blob))
    : await createImageBitmap(asset.blob);
  cache.set(asset.file.assetId, bitmap);
  return bitmap;
}

export function drawFittedImage(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  naturalWidth: number,
  naturalHeight: number,
  frame: SheetRectMm,
  outW: number,
  outH: number,
  active: ImageTransform,
  sourceView: boolean,
  imageFit: LayoutPlacement['imageFit'],
): void {
  const { crop } = active;
  const mode = sourceView ? 'fit' : (imageFit ?? 'fit');
  const fit = computePlacementImageGeometry(
    { width: naturalWidth, height: naturalHeight },
    { width: frame.widthMm, height: frame.heightMm },
    mode,
    active,
  );
  ctx.save();
  ctx.scale(outW / frame.widthMm, outH / frame.heightMm);
  ctx.translate(fit.centerX, fit.centerY);
  if (mode === 'fill' && active.rotationDeg) {
    ctx.rotate((active.rotationDeg * Math.PI) / 180);
  }
  ctx.scale(active.flipX ? -1 : 1, active.flipY ? -1 : 1);
  ctx.drawImage(
    source,
    crop.x * srcW,
    crop.y * srcH,
    crop.width * srcW,
    crop.height * srcH,
    -fit.width / 2,
    -fit.height / 2,
    fit.width,
    fit.height,
  );
  ctx.restore();
}

export async function renderBufferedPlacement(input: {
  source: CanvasImageSource;
  srcW: number;
  srcH: number;
  item: LayoutPlacement;
  naturalWidth: number;
  naturalHeight: number;
  frame: SheetRectMm;
  outW: number;
  outH: number;
  workerPool: AdjustmentWorkerPool;
  sourceView: boolean;
  showBackdrop: boolean;
  signal?: AbortSignal | undefined;
}): Promise<HTMLCanvasElement> {
  const work = document.createElement('canvas');
  work.width = Math.max(2, Math.round(input.outW));
  work.height = Math.max(2, Math.round(input.outH));
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) return work;

  const active = input.sourceView ? DEFAULT_IMAGE_TRANSFORM : input.item.transform;
  try {
    if (input.showBackdrop && input.item.background?.mode === 'solid') {
      wCtx.fillStyle = input.item.background.fillColor;
      wCtx.fillRect(0, 0, work.width, work.height);
    }
    drawFittedImage(
      wCtx,
      input.source,
      input.srcW,
      input.srcH,
      input.naturalWidth,
      input.naturalHeight,
      input.frame,
      work.width,
      work.height,
      active,
      input.sourceView,
      input.item.imageFit,
    );
    if (!input.sourceView && hasToneChanges(input.item.adjustments)) {
      const imgData = wCtx.getImageData(0, 0, work.width, work.height);
      const out = await input.workerPool.process(
        imgData.data,
        work.width,
        work.height,
        input.item.adjustments,
        input.signal,
      );
      imgData.data.set(out);
      wCtx.putImageData(imgData, 0, 0);
    }
    if (!isPerspectiveIdentity(active.perspective)) {
      const warped = document.createElement('canvas');
      warped.width = work.width;
      warped.height = work.height;
      const warpCtx = warped.getContext('2d');
      if (warpCtx)
        drawPerspectiveWarpedCanvas(warpCtx, work, active.perspective, warped.width, warped.height);
      releaseCanvas(work);
      return warped;
    }
    return work;
  } catch (err) {
    releaseCanvas(work);
    throw err;
  }
}
