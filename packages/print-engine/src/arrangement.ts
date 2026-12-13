import {
  EDITOR_RESOURCE_LIMITS,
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

/**
 * Automatically arranges items or copies across a sheet, spilling onto new pages when needed.
 */
export function autoArrangeItemsOnSheet(
  templates: readonly LayoutPlacement[],
  canvas: SheetCanvasSpec,
  mode: { kind: 'count'; copiesPerTemplate: number } | { kind: 'fill_page' },
  idGenerator: () => string,
): { items: LayoutPlacement[]; pageCount: number } {
  if (templates.length === 0) return { items: [], pageCount: 1 };
  const ref = templates[0]!;
  const cellW = Math.min(
    ref.widthMm,
    Math.max(MIN_PHOTO_FRAME_MM, canvas.widthMm - canvas.marginMm * 2),
  );
  const cellH = Math.min(
    ref.heightMm,
    Math.max(MIN_PHOTO_FRAME_MM, canvas.heightMm - canvas.marginMm * 2),
  );
  const stepX = cellW + canvas.spacingMm;
  const stepY = cellH + canvas.spacingMm;
  const cols = Math.max(
    1,
    Math.floor((canvas.widthMm - canvas.marginMm * 2 + canvas.spacingMm) / stepX),
  );
  const rows = Math.max(
    1,
    Math.floor((canvas.heightMm - canvas.marginMm * 2 + canvas.spacingMm) / stepY),
  );
  const perPage = cols * rows;

  const expanded: LayoutPlacement[] = [];
  if (mode.kind === 'fill_page') {
    for (let slot = 0; slot < perPage; slot += 1) {
      expanded.push(templates[slot % templates.length]!);
    }
  } else {
    const count = Math.max(
      1,
      Math.min(EDITOR_RESOURCE_LIMITS.maxItemsPerLayout, mode.copiesPerTemplate),
    );
    for (const tpl of templates) {
      for (let c = 0; c < count; c += 1) {
        if (expanded.length < EDITOR_RESOURCE_LIMITS.maxItemsPerLayout) expanded.push(tpl);
      }
    }
  }

  let maxPage = 0;
  const placed = expanded.map((tpl, idx) => {
    const pageIndex = Math.min(
      EDITOR_RESOURCE_LIMITS.maxPagesPerLayout - 1,
      Math.floor(idx / perPage),
    );
    maxPage = Math.max(maxPage, pageIndex);
    const onPage = idx % perPage;
    const col = onPage % cols;
    const row = Math.floor(onPage / cols);
    return clampPlacementToSheet(
      {
        ...tpl,
        id: idGenerator(),
        pageIndex,
        xMm: Number((canvas.marginMm + col * stepX).toFixed(2)),
        yMm: Number((canvas.marginMm + row * stepY).toFixed(2)),
        widthMm: cellW,
        heightMm: cellH,
        zIndex: idx,
      },
      canvas,
    );
  });

  return { items: placed, pageCount: maxPage + 1 };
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
