import {
  EDITOR_RESOURCE_LIMITS,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import {
  computeMinimumRotationCoverZoom,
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
  resolveRenderTransform,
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
  outW: number;
  outH: number;
  workerPool: AdjustmentWorkerPool;
  beforeMode: boolean;
  fullSourcePreview?: boolean | undefined;
  signal?: AbortSignal | undefined;
}): Promise<HTMLCanvasElement> {
  const work = document.createElement('canvas');
  work.width = Math.max(2, Math.round(input.outW));
  work.height = Math.max(2, Math.round(input.outH));
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) return work;

  const active = resolveRenderTransform(
    input.item.transform,
    input.beforeMode,
    Boolean(input.fullSourcePreview),
  );
  try {
    const sx = active.crop.x * input.srcW;
    const sy = active.crop.y * input.srcH;
    const sw = Math.max(1, active.crop.width * input.srcW);
    const sh = Math.max(1, active.crop.height * input.srcH);
    const coverZoom =
      active.crop.aspectLocked && active.rotationDeg !== 0 && !input.beforeMode
        ? Math.max(
            active.zoom,
            computeMinimumRotationCoverZoom(active.rotationDeg, work.width, work.height),
          )
        : active.zoom;
    if (!input.beforeMode && input.item.background?.mode === 'solid') {
      wCtx.fillStyle = input.item.background.fillColor;
      wCtx.fillRect(0, 0, work.width, work.height);
    }

    wCtx.save();
    wCtx.translate(
      work.width / 2 + active.panX * (work.width / 2),
      work.height / 2 + active.panY * (work.height / 2),
    );
    wCtx.rotate((active.rotationDeg * Math.PI) / 180);
    wCtx.scale((active.flipX ? -1 : 1) * coverZoom, (active.flipY ? -1 : 1) * coverZoom);
    const scale = active.crop.aspectLocked
      ? Math.max(work.width / sw, work.height / sh)
      : Math.min(work.width / sw, work.height / sh);
    wCtx.drawImage(
      input.source,
      sx,
      sy,
      sw,
      sh,
      (-sw * scale) / 2,
      (-sh * scale) / 2,
      sw * scale,
      sh * scale,
    );
    wCtx.restore();

    if (!input.beforeMode && hasToneChanges(input.item.adjustments)) {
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

    if (!input.beforeMode && !isPerspectiveIdentity(active.perspective)) {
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
  cropPreview?: { itemId: string; fullRect: SheetRectMm } | null | undefined;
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

  const pxPerMm = pageW / input.canvasSpec.widthMm;
  const pageItems = input.items
    .filter((i) => i.pageIndex === input.pageIndex)
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const item of pageItems) {
    if (input.signal?.aborted) return;
    const asset = input.pool.get(item.assetId);
    if (!asset) continue;
    const isFullCropPreview = !input.beforeMode && input.cropPreview?.itemId === item.id;
    const rect = isFullCropPreview && input.cropPreview ? input.cropPreview.fullRect : item;
    const destX = rect.xMm * pxPerMm;
    const destY = rect.yMm * pxPerMm;
    const destW = Math.max(2, rect.widthMm * pxPerMm);
    const destH = Math.max(2, rect.heightMm * pxPerMm);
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
      if (!input.beforeMode && item.background && item.background.mode !== 'original') {
        const mask = await input.pool.ensureSegmentationMask(item.assetId, input.signal);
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
        outW: destW,
        outH: destH,
        workerPool: input.workerPool,
        beforeMode: Boolean(input.beforeMode),
        fullSourcePreview: isFullCropPreview,
        signal: input.signal,
      });
      ctx.drawImage(rendered, destX, destY, destW, destH);
      if (isFullCropPreview) drawCropScrim(ctx, destX, destY, destW, destH, item.transform.crop);
      release(rendered);
    } finally {
      if (mattedCanvas) release(mattedCanvas);
      hiBitmap?.close();
    }
  }

  if (input.canvasSpec.showCuttingGuides) {
    drawSheetCuttingGuides(
      ctx,
      generateCuttingGuideSegments(input.items, input.pageIndex, 3),
      pxPerMm,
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
