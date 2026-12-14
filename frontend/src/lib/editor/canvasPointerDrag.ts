import type {
  LayoutPlacement,
  MaskBrushMode,
  MaskBrushStroke,
  SheetCanvasSpec,
} from '@printdesk/contracts';
import type { CropHandle, SheetRectMm } from '@printdesk/editor-core';

export const HANDLE_CURSORS: Record<CropHandle, string> = {
  nw: 'cursor-nwse-resize',
  se: 'cursor-nwse-resize',
  ne: 'cursor-nesw-resize',
  sw: 'cursor-nesw-resize',
  n: 'cursor-ns-resize',
  s: 'cursor-ns-resize',
  e: 'cursor-ew-resize',
  w: 'cursor-ew-resize',
  center: 'cursor-grab active:cursor-grabbing',
};

function capturePointerSafely(el: Element | null, pointerId: number): void {
  try {
    if (el && 'setPointerCapture' in el) el.setPointerCapture(pointerId);
  } catch {
    // Synthetic or already-released pointers do not support pointer capture.
  }
}

function releasePointerSafely(el: Element | null, pointerId: number): void {
  try {
    if (el && 'hasPointerCapture' in el && el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore already-released capture.
  }
}

function attachPointerDragListeners(
  targetEl: Element | null,
  pointerId: number,
  onMove: (me: PointerEvent) => void,
  onFinish: (endEv: PointerEvent) => void,
  coalesce = false,
): void {
  capturePointerSafely(targetEl, pointerId);
  let rafId = 0;
  let pendingMove: PointerEvent | null = null;
  const flushMove = () => {
    rafId = 0;
    if (!pendingMove) return;
    const ev = pendingMove;
    pendingMove = null;
    onMove(ev);
  };
  const onPointerMove = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    if (!coalesce || typeof requestAnimationFrame !== 'function') {
      onMove(ev);
      return;
    }
    pendingMove = ev;
    if (!rafId) rafId = requestAnimationFrame(flushMove);
  };
  const onEnd = (endEv: PointerEvent) => {
    if (endEv.pointerId !== pointerId) return;
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    flushMove();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onEnd);
    window.removeEventListener('pointercancel', onEnd);
    releasePointerSafely(targetEl, pointerId);
    onFinish(endEv);
  };
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onEnd);
}

export function startSheetFrameDrag(input: {
  ev: React.PointerEvent;
  surface: HTMLDivElement;
  canvasSpec: SheetCanvasSpec;
  onDrag: (dxMm: number, dyMm: number) => void;
  onFinish: () => void;
}): void {
  const rect = input.surface.getBoundingClientRect();
  const { clientX, clientY, pointerId, currentTarget } = input.ev;
  attachPointerDragListeners(
    currentTarget,
    pointerId,
    (me) =>
      input.onDrag(
        ((me.clientX - clientX) / rect.width) * input.canvasSpec.widthMm,
        ((me.clientY - clientY) / rect.height) * input.canvasSpec.heightMm,
      ),
    input.onFinish,
    true,
  );
}

export function handleArrowKey(
  e: React.KeyboardEvent,
  step: number,
  onNudge: (dx: number, dy: number) => void,
): void {
  let dx = 0;
  let dy = 0;
  if (e.key === 'ArrowRight') dx = step;
  else if (e.key === 'ArrowLeft') dx = -step;
  else if (e.key === 'ArrowDown') dy = step;
  else if (e.key === 'ArrowUp') dy = -step;
  else return;
  e.preventDefault();
  e.stopPropagation();
  onNudge(dx, dy);
}

export function startCanvasCropDrag(input: {
  ev: React.PointerEvent;
  surface: HTMLDivElement;
  fullRect: SheetRectMm;
  canvasSpec: SheetCanvasSpec;
  onDragCrop: (dx: number, dy: number) => void;
  onEndCrop: () => void;
}): void {
  const rect = input.surface.getBoundingClientRect();
  const fullPxW = Math.max(10, (input.fullRect.widthMm / input.canvasSpec.widthMm) * rect.width);
  const fullPxH = Math.max(10, (input.fullRect.heightMm / input.canvasSpec.heightMm) * rect.height);
  const startX = input.ev.clientX;
  const startY = input.ev.clientY;
  attachPointerDragListeners(
    input.ev.currentTarget as Element | null,
    input.ev.pointerId,
    (me) => {
      const dx = (me.clientX - startX) / fullPxW;
      const dy = (me.clientY - startY) / fullPxH;
      input.onDragCrop(dx, dy);
    },
    input.onEndCrop,
    true,
  );
}

/** Captures normalized [0..1] brush points across an active photo box and commits one stroke on release. */
export function startCanvasMaskBrushDraw(input: {
  ev: React.PointerEvent;
  itemEl: HTMLElement;
  mode: MaskBrushMode;
  radiusNorm: number;
  onCommitStroke: (stroke: MaskBrushStroke) => void;
}): void {
  const rect = input.itemEl.getBoundingClientRect();
  const normalize = (value: number) => Number(Math.min(1, Math.max(0, value)).toFixed(4));
  const toPoint = (clientX: number, clientY: number) => ({
    x: normalize((clientX - rect.left) / rect.width),
    y: normalize((clientY - rect.top) / rect.height),
  });
  const points = [toPoint(input.ev.clientX, input.ev.clientY)];
  attachPointerDragListeners(
    input.itemEl,
    input.ev.pointerId,
    (me) => {
      if (points.length >= 256) return;
      const pt = toPoint(me.clientX, me.clientY);
      const prev = points[points.length - 1]!;
      if (Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 0.004) points.push(pt);
    },
    (endEv) => {
      if (endEv.type !== 'pointercancel') {
        input.onCommitStroke({ mode: input.mode, radiusNorm: input.radiusNorm, points });
      }
    },
  );
}

/** Starts a sheet placement move (and touch long-press context menu) without mutating source geometry. */
export function dispatchCanvasItemPointerDown(
  ev: React.PointerEvent<HTMLElement>,
  surface: HTMLDivElement | null,
  item: LayoutPlacement,
  editor: {
    doc: { canvasSpec: SheetCanvasSpec };
    selectPlacement: (id: string, additive: boolean) => void;
    moveItem: (id: string, xMm: number, yMm: number, asGesture?: boolean) => void;
    clearGuides: () => void;
    setGestureActive: (active: boolean) => void;
  },
  onLongPress?: (x: number, y: number) => void,
): void {
  if (!surface || !ev.isPrimary || ev.button !== 0) return;
  ev.stopPropagation();
  editor.selectPlacement(item.id, ev.shiftKey || ev.metaKey || ev.ctrlKey);
  editor.setGestureActive(true);
  const startX = ev.clientX;
  const startY = ev.clientY;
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
      if (timer && Math.hypot(me.clientX - startX, me.clientY - startY) > 6) cancelTimer();
      editor.moveItem(
        item.id,
        item.xMm + ((me.clientX - startX) / rect.width) * editor.doc.canvasSpec.widthMm,
        item.yMm + ((me.clientY - startY) / rect.height) * editor.doc.canvasSpec.heightMm,
        true,
      );
    },
    () => {
      cancelTimer();
      if (!longPressed) {
        editor.clearGuides();
        editor.setGestureActive(false);
      }
    },
    true,
  );
}
