import type {
  LayoutPlacement,
  MaskBrushMode,
  MaskBrushStroke,
  SheetCanvasSpec,
} from '@printdesk/contracts';
import type { SheetRectMm } from '@printdesk/editor-core';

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
): void {
  capturePointerSafely(targetEl, pointerId);
  const onPointerMove = (ev: PointerEvent) => {
    if (ev.pointerId === pointerId) onMove(ev);
  };
  const onEnd = (endEv: PointerEvent) => {
    if (endEv.pointerId !== pointerId) return;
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
  let lastX = input.ev.clientX;
  let lastY = input.ev.clientY;
  attachPointerDragListeners(
    input.ev.currentTarget as Element | null,
    input.ev.pointerId,
    (me) => {
      const dx = (me.clientX - lastX) / fullPxW;
      const dy = (me.clientY - lastY) / fullPxH;
      lastX = me.clientX;
      lastY = me.clientY;
      input.onDragCrop(dx, dy);
    },
    input.onEndCrop,
  );
}

/** Captures normalized [0..1] brush points across an active photo box and commits one stroke on release. */
export function startCanvasMaskBrushDraw(input: {
  ev: React.PointerEvent;
  itemEl: HTMLElement;
  item: LayoutPlacement;
  mode: MaskBrushMode;
  radiusNorm: number;
  onCommitStroke: (stroke: MaskBrushStroke) => void;
}): void {
  const rect = input.itemEl.getBoundingClientRect();
  const crop = input.item.transform.crop;
  const toPoint = (clientX: number, clientY: number) => {
    const bx = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    const by = Math.min(1, Math.max(0, (clientY - rect.top) / Math.max(1, rect.height)));
    return {
      x: Number(Math.min(1, Math.max(0, crop.x + bx * crop.width)).toFixed(4)),
      y: Number(Math.min(1, Math.max(0, crop.y + by * crop.height)).toFixed(4)),
    };
  };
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

/** Routes item pointer interaction to either mask brush capture or placement move drag. */
export function dispatchCanvasItemPointerDown(
  ev: React.PointerEvent<HTMLElement>,
  surface: HTMLDivElement | null,
  item: LayoutPlacement,
  isSelected: boolean,
  brush: {
    mode?: 'off' | MaskBrushMode;
    radiusNorm?: number;
    onCommit?: ((stroke: MaskBrushStroke) => void) | undefined;
  },
  editor: {
    doc: { canvasSpec: SheetCanvasSpec };
    selectPlacement: (id: string, additive: boolean) => void;
    moveItem: (id: string, xMm: number, yMm: number, asGesture?: boolean) => void;
    clearGuides: () => void;
    setGestureActive: (active: boolean) => void;
  },
): void {
  if (!surface || !ev.isPrimary || ev.button !== 0) return;
  ev.stopPropagation();
  const mode = brush.mode ?? 'off';
  if (isSelected && mode !== 'off' && brush.onCommit) {
    startCanvasMaskBrushDraw({
      ev,
      itemEl: ev.currentTarget,
      item,
      mode,
      radiusNorm: brush.radiusNorm ?? 0.04,
      onCommitStroke: brush.onCommit,
    });
    return;
  }
  editor.selectPlacement(item.id, ev.shiftKey || ev.metaKey || ev.ctrlKey);
  editor.setGestureActive(true);
  startSheetFrameDrag({
    ev,
    surface,
    canvasSpec: editor.doc.canvasSpec,
    onDrag: (dx, dy) => editor.moveItem(item.id, item.xMm + dx, item.yMm + dy, true),
    onFinish: () => {
      editor.clearGuides();
      editor.setGestureActive(false);
    },
  });
}
