'use client';

import type { KeyboardEvent, PointerEvent } from 'react';
import type { PhotoResizeHandle } from '@printdesk/print-engine';
import { getRotatedHandleCursor } from '../../lib/editor/canvasRotationDrag';
import { Button } from '../ui/Button';

export interface PhotoCornerEdgeHandleProps {
  handle: PhotoResizeHandle;
  coords: readonly [number, number];
  kind: 'Crop' | 'Resize';
  rotationDeg: number;
  disabled: boolean;
  extraKeyShortcuts?: string;
  onPointerDown: (ev: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown: (ev: KeyboardEvent<HTMLButtonElement>) => void;
}

/** Shared non-overlapping touch-friendly corner/edge handle button for resize and inline crop. */
export function PhotoCornerEdgeHandle({
  handle,
  coords: [x, y],
  kind,
  rotationDeg,
  disabled,
  extraKeyShortcuts,
  onPointerDown,
  onKeyDown,
}: PhotoCornerEdgeHandleProps) {
  const isCorner = x !== 0 && y !== 0;
  return (
    <Button
      variant="canvas"
      aria-label={`${kind} handle ${handle}`}
      aria-keyshortcuts={
        extraKeyShortcuts
          ? `ArrowUp ArrowDown ArrowLeft ArrowRight ${extraKeyShortcuts}`
          : 'ArrowUp ArrowDown ArrowLeft ArrowRight'
      }
      disabled={disabled}
      style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%` }}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      className={`pointer-events-auto flex h-[clamp(14px,48%,44px)] w-[clamp(14px,48%,44px)] -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full sm:h-[clamp(14px,48%,28px)] sm:w-[clamp(14px,48%,28px)] ${isCorner ? 'z-20' : 'z-10'} ${getRotatedHandleCursor(handle, rotationDeg)}`}
    >
      <span className="h-3 w-3 rounded-full border-2 border-[var(--color-accent)] bg-white shadow-sm" />
    </Button>
  );
}
