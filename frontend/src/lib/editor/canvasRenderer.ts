import {
  DEFAULT_IMAGE_TRANSFORM,
  EDITOR_RESOURCE_LIMITS,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { isPerspectiveIdentity, type SheetRectMm } from '@printdesk/editor-core';
import { generateCuttingGuideSegments, mmToPixelsAtDpi } from '@printdesk/print-engine';
import type { AdjustmentWorkerPool } from './adjustmentWorkerClient';
import { ensureMattedSourceCanvas } from './backgroundMatteCanvas';
import type { EditorImageResourcePool } from './imageResourcePool';
import { drawSheetCuttingGuides, hasToneChanges } from './perspectiveWarp';
import {
  acquireExportBitmap,
  drawFittedImage,
  releaseCanvas,
  renderBufferedPlacement,
} from './placementRenderer';

export interface SheetSourcePreview {
  tool: 'crop' | 'brush';
  itemId: string;
  fullRect: SheetRectMm;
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
  exportBitmaps?: Map<string, ImageBitmap> | undefined;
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

  const ownsBitmaps = !input.exportBitmaps;
  const bitmapCache = input.exportBitmaps ?? new Map<string, ImageBitmap>();
  try {
    for (const item of pageItems) {
      if (input.signal?.aborted) return;
      const asset = input.pool.get(item.assetId);
      if (!asset) continue;
      const rect = input.sourcePreview?.fullRect ?? item;
      const showBackdrop = !input.beforeMode && input.sourcePreview?.tool !== 'crop';
      const sourceView = Boolean(input.beforeMode || input.sourcePreview);
      const [destX, destY] = [rect.xMm * pxPerMmX, rect.yMm * pxPerMmY];
      const [destW, destH] = [
        Math.max(2, rect.widthMm * pxPerMmX),
        Math.max(2, rect.heightMm * pxPerMmY),
      ];

      const hiBitmap =
        input.highResExport && typeof createImageBitmap === 'function'
          ? await acquireExportBitmap(asset, bitmapCache)
          : null;
      const rawSource = hiBitmap ?? asset.previewCanvas;
      const [rawSrcW, rawSrcH] = hiBitmap
        ? [hiBitmap.width, hiBitmap.height]
        : [asset.previewCanvas.width, asset.previewCanvas.height];
      let matted: { canvas: HTMLCanvasElement; ownedByCaller: boolean } | null = null;
      try {
        if (showBackdrop && item.background && item.background.mode !== 'original') {
          const mask = await input.pool.ensureSegmentationMask(item.assetId, {
            signal: input.signal,
          });
          matted = await ensureMattedSourceCanvas({
            source: rawSource,
            srcW: rawSrcW,
            srcH: rawSrcH,
            mask,
            spec: item.background,
            highResExport: Boolean(input.highResExport),
            workerPool: input.workerPool,
            asset,
            signal: input.signal,
          });
        }
        const src = matted ? matted.canvas : rawSource;
        const [srcW, srcH] = matted
          ? [matted.canvas.width, matted.canvas.height]
          : [rawSrcW, rawSrcH];
        const active = sourceView ? DEFAULT_IMAGE_TRANSFORM : item.transform;
        const canDirectDraw =
          typeof ctx.clip === 'function' &&
          typeof ctx.rect === 'function' &&
          (sourceView || !hasToneChanges(item.adjustments)) &&
          isPerspectiveIdentity(active.perspective);

        const cx = destX + destW / 2;
        const cy = destY + destH / 2;
        const rotateFrame = !sourceView && (item.imageFit ?? 'fit') === 'fit';
        const rotRad = rotateFrame && active.rotationDeg ? (active.rotationDeg * Math.PI) / 180 : 0;

        if (canDirectDraw) {
          ctx.save();
          ctx.translate(cx, cy);
          if (rotRad) ctx.rotate(rotRad);
          ctx.beginPath();
          ctx.rect(-destW / 2, -destH / 2, destW, destH);
          ctx.clip();
          if (showBackdrop && item.background?.mode === 'solid') {
            ctx.fillStyle = item.background.fillColor;
            ctx.fillRect(-destW / 2, -destH / 2, destW, destH);
          }
          ctx.translate(-destW / 2, -destH / 2);
          drawFittedImage(
            ctx,
            src,
            srcW,
            srcH,
            asset.naturalWidth,
            asset.naturalHeight,
            rect,
            destW,
            destH,
            active,
            sourceView,
            item.imageFit,
          );
          ctx.restore();
        } else {
          const rendered = await renderBufferedPlacement({
            source: src,
            srcW,
            srcH,
            item,
            frame: rect,
            naturalWidth: asset.naturalWidth,
            naturalHeight: asset.naturalHeight,
            outW: destW,
            outH: destH,
            workerPool: input.workerPool,
            sourceView,
            showBackdrop,
            signal: input.signal,
          });
          if (input.signal?.aborted) {
            releaseCanvas(rendered);
            return;
          }
          ctx.save();
          ctx.translate(cx, cy);
          if (rotRad) ctx.rotate(rotRad);
          ctx.drawImage(rendered, -destW / 2, -destH / 2, destW, destH);
          ctx.restore();
          releaseCanvas(rendered);
        }
      } finally {
        if (matted?.ownedByCaller) releaseCanvas(matted.canvas);
      }
    }
  } finally {
    if (ownsBitmaps) {
      bitmapCache.forEach((bmp) => bmp.close());
      bitmapCache.clear();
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
