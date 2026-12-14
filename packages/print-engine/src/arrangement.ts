import {
  getRotatedRectMetrics,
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

function findClosestAxisSnap(
  anchors: readonly number[],
  targets: readonly number[],
  thresholdMm: number,
): { delta: number; guidePos: number } | null {
  let bestDelta = Infinity;
  let bestGuide = 0;
  for (const anchor of anchors) {
    for (const target of targets) {
      const delta = target - anchor;
      if (Math.abs(delta) <= thresholdMm && Math.abs(delta) < Math.abs(bestDelta)) {
        bestDelta = delta;
        bestGuide = target;
      }
    }
  }
  return Number.isFinite(bestDelta) ? { delta: bestDelta, guidePos: bestGuide } : null;
}

/**
 * Snaps a dragged placement's rotated edges and center toward sheet margins, sheet center,
 * and same-page sibling edges/centers, emitting accurate non-printable guide line positions.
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

  const xTargets = [canvas.marginMm, canvas.widthMm / 2, canvas.widthMm - canvas.marginMm];
  const yTargets = [canvas.marginMm, canvas.heightMm / 2, canvas.heightMm - canvas.marginMm];
  for (const other of samePageItems) {
    if (other.id === candidate.id) continue;
    const m = getRotatedRectMetrics(other, other.transform.rotationDeg);
    xTargets.push(
      m.aabb.minX,
      m.cx,
      m.aabb.maxX,
      m.aabb.maxX + canvas.spacingMm,
      m.aabb.minX - canvas.spacingMm,
    );
    yTargets.push(
      m.aabb.minY,
      m.cy,
      m.aabb.maxY,
      m.aabb.maxY + canvas.spacingMm,
      m.aabb.minY - canvas.spacingMm,
    );
  }

  const cand = getRotatedRectMetrics(candidate, candidate.transform.rotationDeg);
  const snapX = findClosestAxisSnap(
    [cand.aabb.minX, cand.cx, cand.aabb.maxX],
    xTargets,
    thresholdMm,
  );
  const snapY = findClosestAxisSnap(
    [cand.aabb.minY, cand.cy, cand.aabb.maxY],
    yTargets,
    thresholdMm,
  );

  const guides: SnapGuideLine[] = [];
  if (snapX) guides.push({ axis: 'x', positionMm: Number(snapX.guidePos.toFixed(2)) });
  if (snapY) guides.push({ axis: 'y', positionMm: Number(snapY.guidePos.toFixed(2)) });

  return {
    placement: finalize({
      ...candidate,
      xMm: candidate.xMm + (snapX?.delta ?? 0),
      yMm: candidate.yMm + (snapY?.delta ?? 0),
    }),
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

/**
 * Generates corner cutting-guide ticks offset cleanly outside true rotated image corners
 * so marks never touch photo ink or overlap adjacent photos.
 */
export function generateCuttingGuideSegments(
  items: readonly LayoutPlacement[],
  pageIndex: number,
  markLenMm = 2,
  gapMm = 0.75,
): CuttingGuideSegment[] {
  const segments: CuttingGuideSegment[] = [];
  for (const item of items) {
    if (item.pageIndex !== pageIndex) continue;
    const { corners } = getRotatedRectMetrics(item, item.transform.rotationDeg);
    const [tl, tr, br, bl] = corners;
    const pairs: Array<[typeof tl, typeof tl, typeof tl]> = [
      [tl, tr, bl],
      [tr, tl, br],
      [br, bl, tr],
      [bl, br, tl],
    ];
    for (const [corner, adjA, adjB] of pairs) {
      for (const neighbor of [adjA, adjB]) {
        const dx = corner.x - neighbor.x;
        const dy = corner.y - neighbor.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) continue;
        const ux = dx / len;
        const uy = dy / len;
        segments.push({
          x1Mm: corner.x + ux * gapMm,
          y1Mm: corner.y + uy * gapMm,
          x2Mm: corner.x + ux * (gapMm + markLenMm),
          y2Mm: corner.y + uy * (gapMm + markLenMm),
        });
      }
    }
  }
  return segments;
}
