import {
  MIN_PHOTO_FRAME_MM,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';

export interface SnapGuideLine {
  axis: 'x' | 'y';
  positionMm: number;
}

export interface CuttingGuideSegment {
  x1Mm: number;
  y1Mm: number;
  x2Mm: number;
  y2Mm: number;
}

export function clampPlacementToSheet(
  item: LayoutPlacement,
  canvas: SheetCanvasSpec,
): LayoutPlacement {
  const widthMm = Math.min(canvas.widthMm, Math.max(MIN_PHOTO_FRAME_MM, item.widthMm));
  const heightMm = Math.min(canvas.heightMm, Math.max(MIN_PHOTO_FRAME_MM, item.heightMm));
  const xMm = Math.min(Math.max(0, canvas.widthMm - widthMm), Math.max(0, item.xMm));
  const yMm = Math.min(Math.max(0, canvas.heightMm - heightMm), Math.max(0, item.yMm));
  return {
    ...item,
    xMm: Number(xMm.toFixed(2)),
    yMm: Number(yMm.toFixed(2)),
    widthMm: Number(widthMm.toFixed(2)),
    heightMm: Number(heightMm.toFixed(2)),
  };
}

/**
 * Snaps a dragged placement toward sheet edges/centers and same-page sibling edges.
 */
export function snapPlacementToGuides(
  candidate: LayoutPlacement,
  samePageItems: readonly LayoutPlacement[],
  canvas: SheetCanvasSpec,
  thresholdMm = 2,
): { placement: LayoutPlacement; guides: SnapGuideLine[] } {
  if (!canvas.snapEnabled) {
    return { placement: clampPlacementToSheet(candidate, canvas), guides: [] };
  }

  const xTargets = [canvas.marginMm, canvas.widthMm / 2 - candidate.widthMm / 2];
  const yTargets = [canvas.marginMm, canvas.heightMm / 2 - candidate.heightMm / 2];
  for (const other of samePageItems) {
    if (other.id === candidate.id) continue;
    xTargets.push(other.xMm, other.xMm + other.widthMm + canvas.spacingMm);
    yTargets.push(other.yMm, other.yMm + other.heightMm + canvas.spacingMm);
  }

  let bestX = candidate.xMm;
  let bestY = candidate.yMm;
  const guides: SnapGuideLine[] = [];

  for (const tx of xTargets) {
    if (Math.abs(candidate.xMm - tx) <= thresholdMm) {
      bestX = tx;
      guides.push({ axis: 'x', positionMm: tx });
      break;
    }
  }
  for (const ty of yTargets) {
    if (Math.abs(candidate.yMm - ty) <= thresholdMm) {
      bestY = ty;
      guides.push({ axis: 'y', positionMm: ty });
      break;
    }
  }

  return {
    placement: clampPlacementToSheet({ ...candidate, xMm: bestX, yMm: bestY }, canvas),
    guides,
  };
}

export function reorderPlacementLayer(
  items: readonly LayoutPlacement[],
  id: string,
  action: 'front' | 'back',
): LayoutPlacement[] {
  const target = items.find((i) => i.id === id);
  if (!target) return [...items];
  const rest = items.filter((i) => i.id !== id).sort((a, b) => a.zIndex - b.zIndex);
  const ordered = action === 'front' ? [...rest, target] : [target, ...rest];
  return ordered.map((item, idx) => ({ ...item, zIndex: idx }));
}

export function generateCuttingGuideSegments(
  items: readonly LayoutPlacement[],
  pageIndex: number,
  markLenMm = 3,
): CuttingGuideSegment[] {
  const segments: CuttingGuideSegment[] = [];
  for (const item of items) {
    if (item.pageIndex !== pageIndex) continue;
    const l = item.xMm;
    const r = item.xMm + item.widthMm;
    const t = item.yMm;
    const b = item.yMm + item.heightMm;
    segments.push(
      { x1Mm: l - markLenMm, y1Mm: t, x2Mm: l, y2Mm: t },
      { x1Mm: l, y1Mm: t - markLenMm, x2Mm: l, y2Mm: t },
      { x1Mm: r, y1Mm: t, x2Mm: r + markLenMm, y2Mm: t },
      { x1Mm: r, y1Mm: t - markLenMm, x2Mm: r, y2Mm: t },
      { x1Mm: l - markLenMm, y1Mm: b, x2Mm: l, y2Mm: b },
      { x1Mm: l, y1Mm: b, x2Mm: l, y2Mm: b + markLenMm },
      { x1Mm: r, y1Mm: b, x2Mm: r + markLenMm, y2Mm: b },
      { x1Mm: r, y1Mm: b, x2Mm: r, y2Mm: b + markLenMm },
    );
  }
  return segments;
}
