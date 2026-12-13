import {
  DEFAULT_IMAGE_TRANSFORM,
  EDITOR_RESOURCE_LIMITS,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import {
  computePlacementImageGeometry,
  isPerspectiveIdentity,
  type SheetRectMm,
} from '@printdesk/editor-core';
import { generateCuttingGuideSegments, mmToPixelsAtDpi } from '@printdesk/print-engine';
import type { AdjustmentWorkerPool } from './adjustmentWorkerClient';
import { createMattedSourceCanvas } from './backgroundMatteCanvas';
import type { EditorImageResourcePool } from './imageResourcePool';
import {
  drawPerspectiveWarpedCanvas,
  drawSheetCuttingGuides,
  hasToneChanges,
} from './perspectiveWarp';

export interface SheetSourcePreview {
  tool: 'crop' | 'brush';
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
  sourceView: boolean;
  showBackdrop: boolean;
  signal?: AbortSignal | undefined;
}): Promise<HTMLCanvasElement> {
  const work = document.createElement('canvas');
  work.width = Math.max(2, Math.round(input.outW));
  work.height = Math.max(2, Math.round(input.outH));
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) return work;

  const { sourceView } = input;
  const active = sourceView ? DEFAULT_IMAGE_TRANSFORM : input.item.transform;
  try {
    const { crop } = active;
    const frame = { width: input.frame.widthMm, height: input.frame.heightMm };
    const fit = computePlacementImageGeometry(
      { width: input.naturalWidth, height: input.naturalHeight },
      frame,
      sourceView ? 'fit' : (input.item.imageFit ?? 'fit'),
      active,
    );
    if (input.showBackdrop && input.item.background?.mode === 'solid') {
      wCtx.fillStyle = input.item.background.fillColor;
      wCtx.fillRect(0, 0, work.width, work.height);
    }

    wCtx.save();
    wCtx.scale(work.width / frame.width, work.height / frame.height);
    wCtx.translate(fit.centerX, fit.centerY);
    wCtx.rotate((active.rotationDeg * Math.PI) / 180);
    wCtx.scale(active.flipX ? -1 : 1, active.flipY ? -1 : 1);
    wCtx.drawImage(
      input.source,
      crop.x * input.srcW,
      crop.y * input.srcH,
      crop.width * input.srcW,
      crop.height * input.srcH,
      -fit.width / 2,
      -fit.height / 2,
      fit.width,
      fit.height,
    );
    wCtx.restore();

    if (!sourceView && hasToneChanges(input.item.adjustments)) {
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
  sourcePreview?: SheetSourcePreview | null | undefined;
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
        (!input.sourcePreview || i.id === input.sourcePreview.itemId),
    )
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const item of pageItems) {
    if (input.signal?.aborted) return;
    const asset = input.pool.get(item.assetId);
    if (!asset) continue;
    const rect = input.sourcePreview?.fullRect ?? item;
    const showBackdrop = !input.beforeMode && input.sourcePreview?.tool !== 'crop';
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
      if (showBackdrop && item.background && item.background.mode !== 'original') {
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
        sourceView: Boolean(input.beforeMode || input.sourcePreview),
        showBackdrop,
        signal: input.signal,
      });
      if (input.signal?.aborted) {
        release(rendered);
        return;
      }
      ctx.drawImage(rendered, destX, destY, destW, destH);
      release(rendered);
    } finally {
      if (mattedCanvas) release(mattedCanvas);
      hiBitmap?.close();
    }
  }

  if (!input.sourcePreview && input.canvasSpec.showCuttingGuides) {
    drawSheetCuttingGuides(
      ctx,
      generateCuttingGuideSegments(input.items, input.pageIndex, 3),
      pxPerMmX,
      pxPerMmY,
    );
  }
}
