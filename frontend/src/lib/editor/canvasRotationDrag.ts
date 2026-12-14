import type { SheetCanvasSpec } from '@printdesk/contracts';
import type { CropHandle, SheetRectMm } from '@printdesk/editor-core';
import { attachPointerDragListeners } from './canvasPointerDrag';

const HANDLE_BASE_ANGLES: Record<Exclude<CropHandle, 'center'>, number> = {
  n: 0,
  ne: 45,
  e: 90,
  se: 135,
  s: 180,
  sw: 225,
  w: 270,
  nw: 315,
};

/** Returns a CSS resize cursor class aligned to the handle's rotated visual orientation. */
export function getRotatedHandleCursor(handle: CropHandle, rotationDeg: number): string {
  if (handle === 'center') return 'cursor-grab active:cursor-grabbing';
  const mod = (((HANDLE_BASE_ANGLES[handle] + rotationDeg) % 180) + 180) % 180;
  if (mod < 22.5 || mod >= 157.5) return 'cursor-ns-resize';
  if (mod < 67.5) return 'cursor-nesw-resize';
  if (mod < 112.5) return 'cursor-ew-resize';
  return 'cursor-nwse-resize';
}

/** Maps a visual crop handle to source crop space when flipX or flipY is active. */
export function mapVisualCropHandle(
  handle: CropHandle,
  flipX: boolean,
  flipY: boolean,
): CropHandle {
  if (handle === 'center') return 'center';
  let h: string = handle;
  if (flipX) {
    if (h.includes('e')) h = h.replace('e', 'w');
    else if (h.includes('w')) h = h.replace('w', 'e');
  }
  if (flipY) {
    if (h.includes('n')) h = h.replace('n', 's');
    else if (h.includes('s')) h = h.replace('s', 'n');
  }
  return h as CropHandle;
}

/** Starts a pointer rotation drag around an item's sheet center (Shift snaps to 15° steps). */
export function startCanvasRotationDrag(input: {
  ev: React.PointerEvent;
  surface: HTMLDivElement;
  canvasSpec: SheetCanvasSpec;
  itemRect: SheetRectMm;
  onRotate: (rotationDeg: number) => void;
  onFinish: () => void;
}): void {
  const rect = input.surface.getBoundingClientRect();
  const cx =
    rect.left +
    ((input.itemRect.xMm + input.itemRect.widthMm / 2) / input.canvasSpec.widthMm) * rect.width;
  const cy =
    rect.top +
    ((input.itemRect.yMm + input.itemRect.heightMm / 2) / input.canvasSpec.heightMm) * rect.height;

  attachPointerDragListeners(
    input.ev.currentTarget as Element | null,
    input.ev.pointerId,
    (me) => {
      let deg = (Math.atan2(me.clientY - cy, me.clientX - cx) * 180) / Math.PI + 90;
      if (deg > 180) deg -= 360;
      if (deg <= -180) deg += 360;
      if (me.shiftKey) {
        deg = Math.round(deg / 15) * 15;
        if (deg <= -180) deg = 180;
      } else {
        deg = Math.round(deg);
      }
      input.onRotate(deg);
    },
    input.onFinish,
    true,
  );
}
