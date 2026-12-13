import type {
  LayoutPlacement,
  MaskBrushMode,
  MaskBrushStroke,
  SheetCanvasSpec,
} from '@printdesk/contracts';
import type { CropHandle } from '@printdesk/editor-core';

export function startCanvasPlacementDrag(input: {
  ev: React.PointerEvent;
  surface: HTMLDivElement;
  item: LayoutPlacement;
  canvasSpec: SheetCanvasSpec;
  onMoveItem: (id: string, xMm: number, yMm: number) => void;
  onClearGuides: () => void;
}): void {
  const rect = input.surface.getBoundingClientRect();
  const startX = input.ev.clientX;
  const startY = input.ev.clientY;
  const origX = input.item.xMm;
  const origY = input.item.yMm;
  const onMove = (me: PointerEvent) => {
    const dxMm = ((me.clientX - startX) / Math.max(1, rect.width)) * input.canvasSpec.widthMm;
    const dyMm = ((me.clientY - startY) / Math.max(1, rect.height)) * input.canvasSpec.heightMm;
    input.onMoveItem(input.item.id, origX + dxMm, origY + dyMm);
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    input.onClearGuides();
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

export function getPlacementBoxStyle(item: LayoutPlacement, canvasSpec: SheetCanvasSpec) {
  return {
    left: `${(item.xMm / canvasSpec.widthMm) * 100}%`,
    top: `${(item.yMm / canvasSpec.heightMm) * 100}%`,
    width: `${(item.widthMm / canvasSpec.widthMm) * 100}%`,
    height: `${(item.heightMm / canvasSpec.heightMm) * 100}%`,
  };
}

export function handlePlacementArrowKey(
  key: string,
  item: LayoutPlacement,
  onMoveItem: (id: string, xMm: number, yMm: number) => void,
): void {
  if (key === 'ArrowRight') onMoveItem(item.id, item.xMm + 2, item.yMm);
  else if (key === 'ArrowLeft') onMoveItem(item.id, item.xMm - 2, item.yMm);
  else if (key === 'ArrowDown') onMoveItem(item.id, item.xMm, item.yMm + 2);
  else if (key === 'ArrowUp') onMoveItem(item.id, item.xMm, item.yMm - 2);
}

export function startCanvasCropDrag(input: {
  ev: React.PointerEvent;
  surface: HTMLDivElement;
  item: LayoutPlacement;
  canvasSpec: SheetCanvasSpec;
  handle: CropHandle;
  imgRatio: number;
  onDragCrop: (handle: CropHandle, dx: number, dy: number, imgRatio: number) => void;
}): void {
  const rect = input.surface.getBoundingClientRect();
  const itemPxW = Math.max(10, (input.item.widthMm / input.canvasSpec.widthMm) * rect.width);
  const itemPxH = Math.max(10, (input.item.heightMm / input.canvasSpec.heightMm) * rect.height);
  let lastX = input.ev.clientX;
  let lastY = input.ev.clientY;
  const onMove = (me: PointerEvent) => {
    const dx = (me.clientX - lastX) / itemPxW;
    const dy = (me.clientY - lastY) / itemPxH;
    lastX = me.clientX;
    lastY = me.clientY;
    input.onDragCrop(input.handle, dx, dy, input.imgRatio);
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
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
  const onMove = (me: PointerEvent) => {
    if (points.length >= 256) return;
    const pt = toPoint(me.clientX, me.clientY);
    const prev = points[points.length - 1]!;
    if (Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 0.004) points.push(pt);
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    input.onCommitStroke({ mode: input.mode, radiusNorm: input.radiusNorm, points });
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

/** Routes item pointer interaction to either mask brush capture or placement move drag. */
export function dispatchCanvasItemPointerDown(input: {
  ev: React.PointerEvent<HTMLElement>;
  surface: HTMLDivElement;
  item: LayoutPlacement;
  canvasSpec: SheetCanvasSpec;
  isSelected: boolean;
  brushMode: 'off' | MaskBrushMode;
  brushRadiusNorm: number;
  onCommitBrushStroke?: ((stroke: MaskBrushStroke) => void) | undefined;
  onSelect: (id: string, additive: boolean) => void;
  onMoveItem: (id: string, xMm: number, yMm: number) => void;
  onClearGuides: () => void;
}): void {
  input.ev.stopPropagation();
  if (input.isSelected && input.brushMode !== 'off' && input.onCommitBrushStroke) {
    startCanvasMaskBrushDraw({
      ev: input.ev,
      itemEl: input.ev.currentTarget,
      item: input.item,
      mode: input.brushMode,
      radiusNorm: input.brushRadiusNorm,
      onCommitStroke: input.onCommitBrushStroke,
    });
    return;
  }
  input.onSelect(input.item.id, input.ev.shiftKey || input.ev.metaKey || input.ev.ctrlKey);
  startCanvasPlacementDrag({
    ev: input.ev,
    surface: input.surface,
    item: input.item,
    canvasSpec: input.canvasSpec,
    onMoveItem: input.onMoveItem,
    onClearGuides: input.onClearGuides,
  });
}
