import type { MaskBrushMode, MaskBrushStroke, SheetCanvasSpec } from '@printdesk/contracts';
import { projectSheetDeltaToCropSpace, type SheetRectMm } from '@printdesk/editor-core';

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

export function attachPointerDragListeners(
  targetEl: Element | null,
  pointerId: number,
  onMove: (me: PointerEvent) => void,
  onFinish: (endEv: PointerEvent | KeyboardEvent) => void,
  coalesce = false,
  cancelOnEscape = false,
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
  const cleanup = () => {
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onEnd);
    window.removeEventListener('pointercancel', onEnd);
    if (cancelOnEscape) window.removeEventListener('keydown', onEscape, true);
    releasePointerSafely(targetEl, pointerId);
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
    if (endEv.type !== 'pointercancel') flushMove();
    cleanup();
    onFinish(endEv);
  };
  const onEscape = (keyEv: KeyboardEvent) => {
    if (keyEv.key !== 'Escape') return;
    keyEv.preventDefault();
    keyEv.stopPropagation();
    cleanup();
    onFinish(keyEv);
  };
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onEnd);
  if (cancelOnEscape) window.addEventListener('keydown', onEscape, true);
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
  rotationDeg?: number;
  flipX?: boolean;
  flipY?: boolean;
  onDragCrop: (dx: number, dy: number) => void;
  onEndCrop: (reason: 'release' | 'cancel' | 'escape') => void;
}): void {
  const rect = input.surface.getBoundingClientRect();
  const startX = input.ev.clientX;
  const startY = input.ev.clientY;
  attachPointerDragListeners(
    input.ev.currentTarget as Element | null,
    input.ev.pointerId,
    (me) => {
      const dxMm = ((me.clientX - startX) / Math.max(10, rect.width)) * input.canvasSpec.widthMm;
      const dyMm = ((me.clientY - startY) / Math.max(10, rect.height)) * input.canvasSpec.heightMm;
      const { deltaX, deltaY } = projectSheetDeltaToCropSpace(
        dxMm,
        dyMm,
        input.fullRect.widthMm,
        input.fullRect.heightMm,
        {
          rotationDeg: input.rotationDeg ?? 0,
          flipX: Boolean(input.flipX),
          flipY: Boolean(input.flipY),
        },
      );
      input.onDragCrop(deltaX, deltaY);
    },
    (endEv) =>
      input.onEndCrop(
        endEv.type === 'keydown' ? 'escape' : endEv.type === 'pointercancel' ? 'cancel' : 'release',
      ),
    true,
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
