import { EDITOR_RESOURCE_LIMITS, type BackgroundReplacementSpec } from '@printdesk/contracts';
import {
  applyBackgroundMatteToRgba,
  type SegmentationConfidenceMask,
} from '@printdesk/editor-core';
import type { AdjustmentWorkerPool } from './adjustmentWorkerClient';
import type { LoadedEditorSourceAsset } from './imageResourcePool';

export function getMatteSpecKey(spec: BackgroundReplacementSpec, highResExport: boolean): string {
  return JSON.stringify([
    highResExport,
    spec.mode,
    spec.fillColor,
    spec.threshold,
    spec.featherPx,
    spec.brushStrokes,
  ]);
}

/**
 * Materializes and caches a bounded matted source canvas using the existing worker pool,
 * reusing cached output across duplicate placements and interactive drags.
 */
export async function ensureMattedSourceCanvas(input: {
  source: CanvasImageSource;
  srcW: number;
  srcH: number;
  mask: SegmentationConfidenceMask;
  spec: BackgroundReplacementSpec;
  highResExport: boolean;
  workerPool?: AdjustmentWorkerPool | undefined;
  asset?: LoadedEditorSourceAsset | undefined;
  signal?: AbortSignal | undefined;
}): Promise<{ canvas: HTMLCanvasElement; ownedByCaller: boolean }> {
  const key = getMatteSpecKey(input.spec, input.highResExport);
  if (input.asset?.mattedCache?.key === key) {
    return { canvas: input.asset.mattedCache.canvas, ownedByCaller: false };
  }

  const maxDim = Math.max(input.srcW, input.srcH, 1);
  const edgeCap = input.highResExport
    ? EDITOR_RESOURCE_LIMITS.maxExportMatteEdgePx
    : EDITOR_RESOURCE_LIMITS.defaultPreviewMaxEdgePx;
  const scale = maxDim > edgeCap ? edgeCap / maxDim : 1;
  const w = Math.max(8, Math.round(input.srcW * scale));
  const h = Math.max(8, Math.round(input.srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { canvas, ownedByCaller: true };

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(input.source, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);

  try {
    const next = input.workerPool
      ? await input.workerPool.processMatte(
          imgData.data,
          w,
          h,
          input.mask,
          input.spec,
          input.signal,
        )
      : applyBackgroundMatteToRgba(imgData.data, w, h, input.mask, input.spec);
    input.signal?.throwIfAborted();
    imgData.data.set(next);
    ctx.putImageData(imgData, 0, 0);
  } catch (err) {
    canvas.width = 0;
    canvas.height = 0;
    throw err;
  }

  if (input.asset) {
    if (input.asset.mattedCache) {
      input.asset.mattedCache.canvas.width = 0;
      input.asset.mattedCache.canvas.height = 0;
    }
    input.asset.mattedCache = { key, canvas };
    return { canvas, ownedByCaller: false };
  }

  return { canvas, ownedByCaller: true };
}
