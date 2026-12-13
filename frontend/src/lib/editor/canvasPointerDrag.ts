import type { LayoutPlacement, SheetCanvasSpec } from '@printdesk/contracts';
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
