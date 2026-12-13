'use client';

import type { LayoutPlacement, SheetCanvasSpec } from '@printdesk/contracts';
import {
  computeCropFullSheetRect,
  NINE_POINT_HANDLES,
  type CropHandle,
  type SheetRectMm,
} from '@printdesk/editor-core';
import { handleCropHandleKeyDown, startCanvasCropDrag } from '../../lib/editor/canvasPointerDrag';

const HANDLE_COORDS: Record<CropHandle, [number, number]> = {
  nw: [0, 0],
  n: [0.5, 0],
  ne: [1, 0],
  e: [1, 0.5],
  se: [1, 1],
  s: [0.5, 1],
  sw: [0, 1],
  w: [0, 0.5],
  center: [0.5, 0.5],
};

const HANDLE_CURSORS: Record<CropHandle, string> = {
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

export interface CropOverlaySvgProps {
  item: LayoutPlacement;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  imgRatio: number;
  disabled: boolean;
  isCropping?: boolean;
  onCropSessionChange?:
    ((session: { itemId: string; fullRect: SheetRectMm } | null) => void) | undefined;
  editor: {
    doc: { canvasSpec: SheetCanvasSpec };
    setGestureActive: (active: boolean) => void;
    dragActiveCrop: (
      handle: CropHandle,
      dx: number,
      dy: number,
      imgRatio: number,
      fullRect?: SheetRectMm,
    ) => void;
  };
}

/** Interactive 9-point crop overlay with non-distorting touch targets and keyboard support. */
export function CropOverlaySvg(props: CropOverlaySvgProps) {
  const raw = props.item.transform.crop;
  const isCropping = Boolean(props.isCropping);
  const hasSubCrop = raw.x > 0.001 || raw.y > 0.001 || raw.width < 0.999 || raw.height < 0.999;
  const displayCrop = isCropping ? raw : { x: 0, y: 0, width: 1, height: 1 };

  return (
    <div className="pointer-events-none relative h-full w-full touch-none">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none h-full w-full overflow-visible"
      >
        {[false, true].map((dashed) => (
          <rect
            key={String(dashed)}
            x={displayCrop.x * 100}
            y={displayCrop.y * 100}
            width={displayCrop.width * 100}
            height={displayCrop.height * 100}
            strokeDasharray={dashed ? '4 3' : undefined}
            vectorEffect="non-scaling-stroke"
            className={
              dashed
                ? 'fill-none stroke-[var(--color-accent)] stroke-[1.5]'
                : 'fill-none stroke-white/90 stroke-[2]'
            }
          />
        ))}
      </svg>
      {NINE_POINT_HANDLES.map((handle) => {
        const [hx, hy] = HANDLE_COORDS[handle];
        const cx = (displayCrop.x + hx * displayCrop.width) * 100;
        const cy = (displayCrop.y + hy * displayCrop.height) * 100;
        const centerActive = handle !== 'center' || isCropping || hasSubCrop;
        return (
          <div
            key={handle}
            role="slider"
            aria-label={`Crop handle ${handle}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(cx)}
            tabIndex={centerActive && !props.disabled ? 0 : -1}
            style={{ left: `${cx}%`, top: `${cy}%` }}
            onPointerDown={(ev) => {
              if (props.disabled || !props.surfaceRef.current || !centerActive) return;
              ev.stopPropagation();
              const fullRect = computeCropFullSheetRect(props.item, props.item.transform.crop);
              props.editor.setGestureActive(true);
              props.onCropSessionChange?.({ itemId: props.item.id, fullRect });
              startCanvasCropDrag({
                ev,
                surface: props.surfaceRef.current,
                fullRect,
                canvasSpec: props.editor.doc.canvasSpec,
                handle,
                imgRatio: props.imgRatio,
                onDragCrop: props.editor.dragActiveCrop,
                onEndCrop: () => {
                  props.editor.setGestureActive(false);
                  props.onCropSessionChange?.(null);
                },
              });
            }}
            onKeyDown={(ev) =>
              !props.disabled &&
              centerActive &&
              handleCropHandleKeyDown(ev, handle, props.imgRatio, (h, dx, dy, ratio) =>
                props.editor.dragActiveCrop(h, dx, dy, ratio),
              )
            }
            className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] sm:h-7 sm:w-7 ${centerActive ? `pointer-events-auto ${HANDLE_CURSORS[handle]}` : 'pointer-events-none opacity-0'}`}
          >
            <span
              className={`rounded-full border-2 border-[var(--color-accent)] bg-white shadow-sm ${handle === 'center' ? 'h-3.5 w-3.5' : 'h-3 w-3'}`}
            />
          </div>
        );
      })}
    </div>
  );
}
