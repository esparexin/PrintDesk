import {
  DEFAULT_IMAGE_TRANSFORM,
  EDITOR_RESOURCE_LIMITS,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import {
  computeImageFitSize,
  isPerspectiveIdentity,
  type SheetRectMm,
} from '@printdesk/editor-core';
import { generateCuttingGuideSegments, mmToPixelsAtDpi } from '@printdesk/print-engine';
import type { AdjustmentWorkerPool } from './adjustmentWorkerClient';
import { createMattedSourceCanvas } from './backgroundMatteCanvas';
import { isRequestAbortedError } from '../apiClient';
import type { EditorImageResourcePool } from './imageResourcePool';
import {
  drawCropScrim,
  drawPerspectiveWarpedCanvas,
  drawSheetCuttingGuides,
  hasToneChanges,
} from './perspectiveWarp';

export interface SheetCropPreviewSession {
  itemId: string;
  fullRect: SheetRectMm;
}

const release = (c: HTMLCanvasElement) => {
  c.width = 0;
  c.height = 0;
};

async function renderSinglePlacement(input: {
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
  fullSource: boolean;
  signal?: AbortSignal | undefined;
}): Promise<HTMLCanvasElement> {
  const work = document.createElement('canvas');
  work.width = Math.max(2, Math.round(input.outW));
  work.height = Math.max(2, Math.round(input.outH));
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) return work;

  const { fullSource } = input;
  const active = fullSource ? DEFAULT_IMAGE_TRANSFORM : input.item.transform;
  try {
    const sx = active.crop.x * input.srcW;
    const sy = active.crop.y * input.srcH;
    const sw = Math.max(1, active.crop.width * input.srcW);
    const sh = Math.max(1, active.crop.height * input.srcH);
    const frame = { width: input.frame.widthMm, height: input.frame.heightMm };
    const fit = computeImageFitSize(
      {
        width: input.naturalWidth * active.crop.width,
        height: input.naturalHeight * active.crop.height,
      },
      frame,
      fullSource ? 'fit' : (input.item.imageFit ?? 'fit'),
      active.rotationDeg,
    );
    if (!fullSource && input.item.background?.mode === 'solid') {
      wCtx.fillStyle = input.item.background.fillColor;
      wCtx.fillRect(0, 0, work.width, work.height);
    }

    wCtx.save();
    wCtx.scale(work.width / frame.width, work.height / frame.height);
    wCtx.translate((frame.width * (1 + active.panX)) / 2, (frame.height * (1 + active.panY)) / 2);
    wCtx.rotate((active.rotationDeg * Math.PI) / 180);
    wCtx.scale((active.flipX ? -1 : 1) * active.zoom, (active.flipY ? -1 : 1) * active.zoom);
    wCtx.drawImage(
      input.source,
      sx,
      sy,
      sw,
      sh,
      -fit.width / 2,
      -fit.height / 2,
      fit.width,
      fit.height,
    );
    wCtx.restore();

    if (!fullSource && hasToneChanges(input.item.adjustments)) {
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
      release(work);
      return warped;
    }
    return work;
  } catch (err) {
    release(work);
    throw err;
  }
}

export async function renderSheetPageCanvas(input: {
  targetCanvas: HTMLCanvasElement;
  pageIndex: number;
  canvasSpec: SheetCanvasSpec;
  items: readonly LayoutPlacement[];
  pool: EditorImageResourcePool;
  workerPool: AdjustmentWorkerPool;
  dpi: number;
  beforeMode?: boolean | undefined;
  highResExport?: boolean | undefined;
  cropPreview?: SheetCropPreviewSession | null | undefined;
  signal?: AbortSignal | undefined;
}): Promise<void> {
  const rawW = mmToPixelsAtDpi(input.canvasSpec.widthMm, input.dpi);
  const rawH = mmToPixelsAtDpi(input.canvasSpec.heightMm, input.dpi);
  const cap = Math.min(
    1,
    Math.sqrt(EDITOR_RESOURCE_LIMITS.maxWorkingImagePixels / Math.max(1, rawW * rawH)),
  );
  const [pageW, pageH] = [
    Math.max(10, Math.round(rawW * cap)),
    Math.max(10, Math.round(rawH * cap)),
  ];
  [input.targetCanvas.width, input.targetCanvas.height] = [pageW, pageH];

  const ctx = input.targetCanvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pageW, pageH);

  const pxPerMmX = pageW / input.canvasSpec.widthMm;
  const pxPerMmY = pageH / input.canvasSpec.heightMm;
  const pageItems = input.items
    .filter(
      (i) =>
        i.pageIndex === input.pageIndex &&
        (!input.cropPreview || i.id === input.cropPreview.itemId),
    )
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const item of pageItems) {
    if (input.signal?.aborted) return;
    const asset = input.pool.get(item.assetId);
    if (!asset) continue;
    const isFullCropPreview = !input.beforeMode && input.cropPreview?.itemId === item.id;
    const rect = isFullCropPreview && input.cropPreview ? input.cropPreview.fullRect : item;
    const destX = rect.xMm * pxPerMmX;
    const destY = rect.yMm * pxPerMmY;
    const destW = Math.max(2, rect.widthMm * pxPerMmX);
    const destH = Math.max(2, rect.heightMm * pxPerMmY);
    let hiBitmap: ImageBitmap | null = null;
    let mattedCanvas: HTMLCanvasElement | null = null;
    try {
      if (input.highResExport && typeof createImageBitmap === 'function') {
        hiBitmap = await createImageBitmap(asset.blob);
      }
      const rawSource = hiBitmap ?? asset.previewCanvas;
      const [rawW, rawH] = hiBitmap
        ? [hiBitmap.width, hiBitmap.height]
        : [asset.previewCanvas.width, asset.previewCanvas.height];
      if (
        !input.beforeMode &&
        !isFullCropPreview &&
        item.background &&
        item.background.mode !== 'original'
      ) {
        const mask = await input.pool.ensureSegmentationMask(item.assetId, {
          signal: input.signal,
        });
        mattedCanvas = createMattedSourceCanvas(
          rawSource,
          rawW,
          rawH,
          mask,
          item.background,
          Boolean(input.highResExport),
        );
      }
      const rendered = await renderSinglePlacement({
        source: mattedCanvas ?? rawSource,
        srcW: mattedCanvas ? mattedCanvas.width : rawW,
        srcH: mattedCanvas ? mattedCanvas.height : rawH,
        item,
        frame: rect,
        naturalWidth: asset.naturalWidth,
        naturalHeight: asset.naturalHeight,
        outW: destW,
        outH: destH,
        workerPool: input.workerPool,
        fullSource: Boolean(input.beforeMode) || isFullCropPreview,
        signal: input.signal,
      });
      if (input.signal?.aborted) {
        release(rendered);
        return;
      }
      ctx.drawImage(rendered, destX, destY, destW, destH);
      if (isFullCropPreview) drawCropScrim(ctx, destX, destY, destW, destH, item.transform.crop);
      release(rendered);
    } finally {
      if (mattedCanvas) release(mattedCanvas);
      hiBitmap?.close();
    }
  }

  if (!input.cropPreview && input.canvasSpec.showCuttingGuides) {
    drawSheetCuttingGuides(
      ctx,
      generateCuttingGuideSegments(input.items, input.pageIndex, 3),
      pxPerMmX,
      pxPerMmY,
    );
  }
}

export function startSheetStageRender(
  input: Omit<Parameters<typeof renderSheetPageCanvas>[0], 'signal'>,
  onRenderError?: (message: string) => void,
): () => void {
  const ctrl = new AbortController();
  void renderSheetPageCanvas({ ...input, signal: ctrl.signal }).catch((err: unknown) => {
    if (!ctrl.signal.aborted && !isRequestAbortedError(err)) {
      onRenderError?.(err instanceof Error ? err.message : 'Unable to render sheet preview.');
    }
  });
  return () => ctrl.abort();
}
