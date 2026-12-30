import type { LayoutPlacement, SheetCanvasSpec } from '@printdesk/contracts';
import * as pe from '@printdesk/print-engine';
import type { SheetRectMm } from '@printdesk/editor-core';
import type { EditorDocumentSnapshot } from './editorDocHelpers';

export type PlacementOriginsMap = ReadonlyMap<string, { xMm: number; yMm: number }>;

export interface GroupMoveRequest {
  origins: PlacementOriginsMap;
  leadId: string;
  dxMm: number;
  dyMm: number;
  bypassSnap?: boolean;
}

export function moveItemInDoc(
  doc: EditorDocumentSnapshot,
  id: string,
  xMm: number,
  yMm: number,
  bypassSnap = false,
): { doc: EditorDocumentSnapshot; guides: pe.SnapGuideLine[] } {
  const target = doc.items.find((i) => i.id === id);
  if (!target) return { doc, guides: [] };
  if (bypassSnap) {
    const clampedX = Number(Math.min(1500, Math.max(-500, xMm)).toFixed(2));
    const clampedY = Number(Math.min(1500, Math.max(-500, yMm)).toFixed(2));
    return {
      doc: {
        ...doc,
        items: doc.items.map((i) =>
          i.id === id ? { ...target, xMm: clampedX, yMm: clampedY } : i,
        ),
      },
      guides: [],
    };
  }
  const samePage = doc.items.filter((i) => i.pageIndex === target.pageIndex);
  const snapped = pe.snapPlacementToGuides(
    { ...target, xMm, yMm },
    samePage,
    doc.canvasSpec,
    2,
    false,
  );
  return {
    doc: { ...doc, items: doc.items.map((i) => (i.id === id ? snapped.placement : i)) },
    guides: snapped.guides,
  };
}

export function moveItemsFromOriginsInDoc(
  doc: EditorDocumentSnapshot,
  req: GroupMoveRequest,
): { doc: EditorDocumentSnapshot; guides: pe.SnapGuideLine[] } {
  const { origins, leadId, dxMm, dyMm, bypassSnap = false } = req;
  if (origins.size === 0) return { doc, guides: [] };
  const leadOrigin = origins.get(leadId);
  if (origins.size === 1 && leadOrigin) {
    return moveItemInDoc(doc, leadId, leadOrigin.xMm + dxMm, leadOrigin.yMm + dyMm, bypassSnap);
  }
  const lead = doc.items.find((i) => i.id === leadId);
  let effDx = dxMm;
  let effDy = dyMm;
  let guides: pe.SnapGuideLine[] = [];
  if (!bypassSnap && lead && leadOrigin) {
    const others = doc.items.filter((i) => i.pageIndex === lead.pageIndex && !origins.has(i.id));
    const snapped = pe.snapPlacementToGuides(
      { ...lead, xMm: leadOrigin.xMm + dxMm, yMm: leadOrigin.yMm + dyMm },
      others,
      doc.canvasSpec,
      2,
      false,
    );
    effDx = snapped.placement.xMm - leadOrigin.xMm;
    effDy = snapped.placement.yMm - leadOrigin.yMm;
    guides = snapped.guides;
  }
  const clamp = (v: number) => Number(Math.min(1500, Math.max(-500, v)).toFixed(2));
  return {
    doc: {
      ...doc,
      items: doc.items.map((item: LayoutPlacement) => {
        const orig = origins.get(item.id);
        return orig
          ? { ...item, xMm: clamp(orig.xMm + effDx), yMm: clamp(orig.yMm + effDy) }
          : item;
      }),
    },
    guides,
  };
}

export function moveSelectedByInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  dxMm: number,
  dyMm: number,
  bypassSnap = true,
): { doc: EditorDocumentSnapshot; guides: pe.SnapGuideLine[] } {
  const set = new Set(selectedIds);
  const origins = new Map(
    doc.items.filter((i) => set.has(i.id)).map((i) => [i.id, { xMm: i.xMm, yMm: i.yMm }]),
  );
  return moveItemsFromOriginsInDoc(doc, {
    origins,
    leadId: selectedIds[0] ?? '',
    dxMm,
    dyMm,
    bypassSnap,
  });
}

export function getPlacementBoxStyle(rect: SheetRectMm, canvasSpec: SheetCanvasSpec) {
  return {
    left: `${(rect.xMm / canvasSpec.widthMm) * 100}%`,
    top: `${(rect.yMm / canvasSpec.heightMm) * 100}%`,
    width: `${(rect.widthMm / canvasSpec.widthMm) * 100}%`,
    height: `${(rect.heightMm / canvasSpec.heightMm) * 100}%`,
  };
}

export function getSheetSurfaceStyle(canvasSpec: SheetCanvasSpec, canvasZoom = 1) {
  const ratio = (canvasSpec.widthMm / Math.max(1, canvasSpec.heightMm)).toFixed(4);
  const baseWidth = `min(100%, 600px, calc(66dvh * ${ratio}))`;
  return {
    aspectRatio: `${canvasSpec.widthMm} / ${canvasSpec.heightMm}`,
    width: canvasZoom === 1 ? baseWidth : `calc(${baseWidth} * ${canvasZoom})`,
  };
}

export function getSnapGuideStyle(axis: 'x' | 'y', posMm: number, canvasSpec: SheetCanvasSpec) {
  const span = axis === 'x' ? canvasSpec.widthMm : canvasSpec.heightMm;
  return { [axis === 'x' ? 'left' : 'top']: `${(posMm / span) * 100}%` };
}

/** Computes auto-fitted canvas pixel dimensions and clamped pan bounds for a measured viewport. */
export function computeViewportSurfaceMetrics(
  canvasSpec: SheetCanvasSpec,
  viewportSize: { width: number; height: number } | null,
  zoom: number,
  paddingPx = 24,
) {
  if (!viewportSize) {
    return { surfaceStyle: getSheetSurfaceStyle(canvasSpec, zoom), maxPanX: 0, maxPanY: 0 };
  }
  const availW = Math.max(80, viewportSize.width - paddingPx);
  const availH = Math.max(80, viewportSize.height - paddingPx);
  const fitScale = Math.min(availW / canvasSpec.widthMm, availH / canvasSpec.heightMm);
  const widthPx = Math.round(canvasSpec.widthMm * fitScale * zoom);
  const heightPx = Math.round(canvasSpec.heightMm * fitScale * zoom);
  return {
    surfaceStyle: {
      aspectRatio: `${canvasSpec.widthMm} / ${canvasSpec.heightMm}`,
      width: `${widthPx}px`,
      height: `${heightPx}px`,
    },
    maxPanX: widthPx > availW ? Math.round((widthPx - availW) / 2 + 40) : 0,
    maxPanY: heightPx > availH ? Math.round((heightPx - availH) / 2 + 40) : 0,
  };
}

/** Locks outer document scroll while full-viewport editor is mounted and returns a restorer. */
export function lockEditorDocumentScroll(): () => void {
  const html = document.documentElement;
  const body = document.body;
  const prevHtml = html.style.overflow;
  const prevBody = body.style.overflow;
  html.style.overflow = 'hidden';
  body.style.overflow = 'hidden';
  return () => {
    html.style.overflow = prevHtml;
    body.style.overflow = prevBody;
  };
}
