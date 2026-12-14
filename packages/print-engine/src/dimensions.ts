import {
  EDITOR_RESOURCE_LIMITS,
  type PhysicalDimensionUnit,
  type SheetCanvasSpec,
} from '@printdesk/contracts';

export const DEFAULT_SHEET_CANVAS_SPEC: SheetCanvasSpec = {
  presetId: 'sheet_a4',
  widthMm: 210,
  heightMm: 297,
  unit: 'mm',
  showCuttingGuides: false,
  snapEnabled: true,
  spacingMm: 3,
  marginMm: 5,
  pageCount: 1,
};

const MM_PER_INCH = 25.4;
const MM_PER_CM = 10;

export function toMillimeters(value: number, unit: PhysicalDimensionUnit): number {
  if (unit === 'in') return Number((value * MM_PER_INCH).toFixed(3));
  if (unit === 'cm') return Number((value * MM_PER_CM).toFixed(3));
  return Number(value.toFixed(3));
}

export function fromMillimeters(mm: number, unit: PhysicalDimensionUnit): number {
  if (unit === 'in') return Number((mm / MM_PER_INCH).toFixed(3));
  if (unit === 'cm') return Number((mm / MM_PER_CM).toFixed(3));
  return Number(mm.toFixed(3));
}

export function mmToPixelsAtDpi(mm: number, dpi = 300): number {
  return Math.max(1, Math.round((mm / MM_PER_INCH) * dpi));
}

/**
 * Computes safe working/preview pixel dimensions bounded by both preview edge and 16 MP pixel cap.
 */
export function computeWorkingImageDimensions(
  naturalWidth: number,
  naturalHeight: number,
  options: { maxPixels?: number; maxEdgePx?: number } = {},
): { width: number; height: number; downscaled: boolean } {
  const w = Math.max(1, naturalWidth);
  const h = Math.max(1, naturalHeight);
  const maxPixels = options.maxPixels ?? EDITOR_RESOURCE_LIMITS.maxWorkingImagePixels;
  const maxEdgePx = options.maxEdgePx ?? EDITOR_RESOURCE_LIMITS.defaultPreviewMaxEdgePx;

  let scale = 1;
  if (Math.max(w, h) > maxEdgePx) {
    scale = Math.min(scale, maxEdgePx / Math.max(w, h));
  }
  if (w * scale * (h * scale) > maxPixels) {
    scale = Math.min(scale, Math.sqrt(maxPixels / (w * h)));
  }

  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    downscaled: scale < 1,
  };
}
