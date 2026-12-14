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
  clampToSheet = true,
): { placement: LayoutPlacement; guides: SnapGuideLine[] } {
  const finalize = (item: LayoutPlacement) =>
    clampToSheet
      ? clampPlacementToSheet(item, canvas)
      : {
          ...item,
          xMm: Number(Math.min(1500, Math.max(-500, item.xMm)).toFixed(2)),
          yMm: Number(Math.min(1500, Math.max(-500, item.yMm)).toFixed(2)),
        };

  if (!canvas.snapEnabled) {
    return { placement: finalize(candidate), guides: [] };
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
    placement: finalize({ ...candidate, xMm: bestX, yMm: bestY }),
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

function rotatePoint(
  xMm: number,
  yMm: number,
  cxMm: number,
  cyMm: number,
  rad: number,
): { x: number; y: number } {
  if (!rad) return { x: xMm, y: yMm };
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = xMm - cxMm;
  const dy = yMm - cyMm;
  return { x: cxMm + dx * cos - dy * sin, y: cyMm + dx * sin + dy * cos };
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
    const cx = (l + r) / 2;
    const cy = (t + b) / 2;
    const rad =
      (item.imageFit ?? 'fit') === 'fit' ? (item.transform.rotationDeg * Math.PI) / 180 : 0;
    const pushSeg = (x1: number, y1: number, x2: number, y2: number) => {
      const p1 = rotatePoint(x1, y1, cx, cy, rad);
      const p2 = rotatePoint(x2, y2, cx, cy, rad);
      segments.push({ x1Mm: p1.x, y1Mm: p1.y, x2Mm: p2.x, y2Mm: p2.y });
    };
    pushSeg(l - markLenMm, t, l, t);
    pushSeg(l, t - markLenMm, l, t);
    pushSeg(r, t, r + markLenMm, t);
    pushSeg(r, t - markLenMm, r, t);
    pushSeg(l - markLenMm, b, l, b);
    pushSeg(l, b, l, b + markLenMm);
    pushSeg(r, b, r + markLenMm, b);
    pushSeg(r, b, r, b + markLenMm);
  }
  return segments;
}
