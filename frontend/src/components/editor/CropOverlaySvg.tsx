'use client';

import type { LayoutPlacement, SheetCanvasSpec } from '@printdesk/contracts';
import { NINE_POINT_HANDLES, type CropHandle } from '@printdesk/editor-core';
import { startCanvasCropDrag } from '../../lib/editor/canvasPointerDrag';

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

export interface CropOverlaySvgProps {
  item: LayoutPlacement;
  canvasSpec: SheetCanvasSpec;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  imgRatio: number;
  disabled: boolean;
  onDragCrop: (handle: CropHandle, dx: number, dy: number, imgRatio: number) => void;
}

/** Interactive SVG overlay rendering 9-point crop handles (4 corners, 4 edges, movable center). */
export function CropOverlaySvg(props: CropOverlaySvgProps) {
  const crop = props.item.transform.crop;
  const cropRect = {
    x: crop.x * 100,
    y: crop.y * 100,
    width: crop.width * 100,
    height: crop.height * 100,
  };
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none h-full w-full touch-none overflow-visible"
    >
      <rect {...cropRect} className="pointer-events-none fill-none stroke-white/90 stroke-[1.5]" />
      <rect
        {...cropRect}
        strokeDasharray="3 2"
        className="pointer-events-none fill-none stroke-[var(--color-accent)] stroke-[1]"
      />
      {NINE_POINT_HANDLES.map((handle) => {
        const [hx, hy] = HANDLE_COORDS[handle];
        const cx = (crop.x + hx * crop.width) * 100;
        const cy = (crop.y + hy * crop.height) * 100;
        return (
          <circle
            key={handle}
            cx={cx}
            cy={cy}
            r={handle === 'center' ? 5.2 : 4.6}
            role="slider"
            aria-label={`Crop handle ${handle}`}
            aria-valuenow={Math.round(cx)}
            tabIndex={0}
            onPointerDown={(ev) => {
              if (props.disabled || !props.surfaceRef.current) return;
              ev.stopPropagation();
              startCanvasCropDrag({
                ev,
                surface: props.surfaceRef.current,
                item: props.item,
                canvasSpec: props.canvasSpec,
                handle,
                imgRatio: props.imgRatio,
                onDragCrop: props.onDragCrop,
              });
            }}
            className="pointer-events-auto cursor-pointer fill-white stroke-[var(--color-accent)] stroke-2"
          />
        );
      })}
    </svg>
  );
}
