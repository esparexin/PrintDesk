import type { BackgroundReplacementSpec } from '@printdesk/contracts';
import {
  applyBackgroundMatteToRgba,
  type SegmentationConfidenceMask,
} from '@printdesk/editor-core';

const MAX_EXPORT_MATTE_EDGE = 2400;

/**
 * Materializes a temporary matted source canvas (applying segmentation mask, feather, brush
 * strokes, and background replacement) bounded in memory for safe preview & 300 DPI export.
 */
export function createMattedSourceCanvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  mask: SegmentationConfidenceMask,
  spec: BackgroundReplacementSpec,
  highResExport: boolean,
): HTMLCanvasElement {
  const maxDim = Math.max(srcW, srcH, 1);
  const edgeCap = highResExport ? MAX_EXPORT_MATTE_EDGE : 1280;
  const scale = maxDim > edgeCap ? edgeCap / maxDim : 1;
  const w = Math.max(8, Math.round(srcW * scale));
  const h = Math.max(8, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const next = applyBackgroundMatteToRgba(imgData.data, w, h, mask, spec);
  imgData.data.set(next);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
