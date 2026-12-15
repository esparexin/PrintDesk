import {
  getRotatedRectMetrics,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import type { SheetRectMm } from '@printdesk/editor-core';
import { attachPointerDragListeners } from './canvasPointerDrag';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function toSheetMm(clientX: number, clientY: number, rect: DOMRect, canvasSpec: SheetCanvasSpec) {
  return {
    x: clamp(
      ((clientX - rect.left) / Math.max(10, rect.width)) * canvasSpec.widthMm,
      0,
      canvasSpec.widthMm,
    ),
    y: clamp(
      ((clientY - rect.top) / Math.max(10, rect.height)) * canvasSpec.heightMm,
      0,
      canvasSpec.heightMm,
    ),
  };
}

function rectsIntersect(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: SheetRectMm,
): boolean {
  return (
    a.maxX >= b.xMm &&
    a.minX <= b.xMm + b.widthMm &&
    a.maxY >= b.yMm &&
    a.minY <= b.yMm + b.heightMm
  );
}

/** Finds page items whose rotated bounding boxes intersect a sheet-space marquee rectangle. */
export function selectIdsInMarqueeRect(
  pageItems: readonly LayoutPlacement[],
  marquee: SheetRectMm,
  baseSelectedIds: readonly string[],
  additive: boolean,
): string[] {
  const hits = pageItems
    .filter((item) =>
      rectsIntersect(getRotatedRectMetrics(item, item.transform.rotationDeg).aabb, marquee),
    )
    .map((item) => item.id);
  if (!additive) return hits;
  const merged = new Set(baseSelectedIds);
  for (const id of hits) merged.add(id);
  return Array.from(merged);
}

/** Starts a single or group sheet placement move (and touch long-press context menu). */
export function dispatchCanvasItemPointerDown(
  ev: React.PointerEvent<HTMLElement>,
  surface: HTMLDivElement | null,
  item: LayoutPlacement,
  editor: {
    doc: { canvasSpec: SheetCanvasSpec };
    selectedIds: readonly string[];
    selectedItems: readonly LayoutPlacement[];
    selectPlacement: (id: string, additive: boolean) => void;
    moveItemsFromOrigins: (req: {
      origins: ReadonlyMap<string, { xMm: number; yMm: number }>;
      leadId: string;
      dxMm: number;
      dyMm: number;
      bypassSnap?: boolean;
    }) => void;
    clearGuides: () => void;
    setGestureActive: (active: boolean) => void;
  },
  onLongPress?: (x: number, y: number) => void,
): void {
  if (!surface || !ev.isPrimary || ev.button !== 0) return;
  ev.stopPropagation();
  const additive = ev.shiftKey || ev.metaKey || ev.ctrlKey;
  const wasSelected = editor.selectedIds.includes(item.id);
  if (additive) {
    editor.selectPlacement(item.id, true);
    if (wasSelected) return;
  } else if (!wasSelected) {
    editor.selectPlacement(item.id, false);
  }
  const dragTargets = !additive && wasSelected ? editor.selectedItems : [item];
  const origins = new Map(dragTargets.map((t) => [t.id, { xMm: t.xMm, yMm: t.yMm }]));
  editor.setGestureActive(true);
  const startX = ev.clientX;
  const startY = ev.clientY;
  let moved = false;
  let longPressed = false;
  const timer =
    ev.pointerType === 'touch' && onLongPress
      ? window.setTimeout(() => {
          longPressed = true;
          editor.clearGuides();
          editor.setGestureActive(false);
          onLongPress(startX, startY);
        }, 480)
      : 0;
  const cancelTimer = () => {
    if (timer) window.clearTimeout(timer);
  };
  const rect = surface.getBoundingClientRect();
  attachPointerDragListeners(
    ev.currentTarget,
    ev.pointerId,
    (me) => {
      if (longPressed) return;
      if (Math.hypot(me.clientX - startX, me.clientY - startY) > 2) moved = true;
      if (timer && Math.hypot(me.clientX - startX, me.clientY - startY) > 6) cancelTimer();
      editor.moveItemsFromOrigins({
        origins,
        leadId: item.id,
        dxMm: ((me.clientX - startX) / rect.width) * editor.doc.canvasSpec.widthMm,
        dyMm: ((me.clientY - startY) / rect.height) * editor.doc.canvasSpec.heightMm,
        bypassSnap: me.altKey,
      });
    },
    () => {
      cancelTimer();
      if (!longPressed) {
        if (!moved && !additive && wasSelected && editor.selectedIds.length > 1) {
          editor.selectPlacement(item.id, false);
        }
        editor.clearGuides();
        editor.setGestureActive(false);
      }
    },
    true,
  );
}

/** Handles empty-canvas click-to-deselect and drag-marquee multi-photo selection at any zoom level. */
export function startCanvasMarqueeOrDeselect(input: {
  ev: React.PointerEvent<HTMLElement>;
  surface: HTMLDivElement | null;
  canvasSpec: SheetCanvasSpec;
  pageItems: readonly LayoutPlacement[];
  initialSelectedIds: readonly string[];
  onPreviewRect: (rect: SheetRectMm | null) => void;
  onSelectIds: (ids: string[]) => void;
  onClearSelection: () => void;
}): void {
  const { ev, surface, canvasSpec, pageItems, initialSelectedIds } = input;
  if (!surface || !ev.isPrimary || ev.button !== 0) return;
  const additive = ev.shiftKey || ev.metaKey || ev.ctrlKey;
  const rect = surface.getBoundingClientRect();
  const startPxX = ev.clientX;
  const startPxY = ev.clientY;
  const startMm = toSheetMm(ev.clientX, ev.clientY, rect, canvasSpec);
  let dragged = false;

  attachPointerDragListeners(
    ev.currentTarget,
    ev.pointerId,
    (me) => {
      if (!dragged && Math.hypot(me.clientX - startPxX, me.clientY - startPxY) < 4) return;
      dragged = true;
      const curMm = toSheetMm(me.clientX, me.clientY, rect, canvasSpec);
      const box: SheetRectMm = {
        xMm: Math.min(startMm.x, curMm.x),
        yMm: Math.min(startMm.y, curMm.y),
        widthMm: Math.abs(curMm.x - startMm.x),
        heightMm: Math.abs(curMm.y - startMm.y),
      };
      input.onPreviewRect(box);
      input.onSelectIds(selectIdsInMarqueeRect(pageItems, box, initialSelectedIds, additive));
    },
    (endEv) => {
      input.onPreviewRect(null);
      if (endEv.type === 'pointercancel') {
        if (dragged) input.onSelectIds([...initialSelectedIds]);
        return;
      }
      if (!dragged && !additive) input.onClearSelection();
    },
  );
}
