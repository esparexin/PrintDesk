'use client';

import { useState } from 'react';
import type { LayoutPlacement, SheetCanvasSpec } from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { startCanvasRotationDrag } from '../../lib/editor/canvasRotationDrag';
import { Button } from '../ui/Button';

export interface PhotoRotationHandleProps {
  item: LayoutPlacement;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  canvasSpec: SheetCanvasSpec;
  disabled: boolean;
  editor: ReturnType<typeof usePhotoEditorState>;
}

/** Direct draggable rotation handle positioned directly above the selected image. */
export function PhotoRotationHandle({
  item,
  surfaceRef,
  canvasSpec,
  disabled,
  editor,
}: PhotoRotationHandleProps) {
  const [dragging, setDragging] = useState(false);

  return (
    <div className="pointer-events-none absolute -top-8 left-1/2 z-[var(--z-sticky-header)] flex -translate-x-1/2 flex-col items-center">
      {dragging && (
        <span
          role="status"
          aria-live="polite"
          className="absolute -top-7 whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--color-text-primary)] px-1.5 py-0.5 text-[length:var(--text-micro)] font-medium tabular-nums text-[var(--color-text-inverse)] shadow-sm"
        >
          {item.transform.rotationDeg}°
        </span>
      )}
      <Button
        variant="canvas"
        disabled={disabled}
        aria-label="Rotate photo handle"
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
        title={`Drag to rotate (${item.transform.rotationDeg}°, hold Shift for 15° steps)`}
        onPointerDown={(ev) => {
          const surface = surfaceRef.current;
          if (!surface || !ev.isPrimary || ev.button !== 0) return;
          ev.stopPropagation();
          setDragging(true);
          editor.setGestureActive(true);
          startCanvasRotationDrag({
            ev,
            surface,
            canvasSpec,
            itemRect: item,
            onRotate: (rotationDeg) => editor.updateSelectedTransform({ rotationDeg }, true),
            onFinish: () => {
              setDragging(false);
              editor.setGestureActive(false);
            },
          });
        }}
        onKeyDown={(ev) => {
          const step = ev.shiftKey ? 15 : 1;
          const delta =
            ev.key === 'ArrowRight' || ev.key === 'ArrowDown'
              ? step
              : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp'
                ? -step
                : 0;
          if (!delta) return;
          ev.preventDefault();
          ev.stopPropagation();
          let next = (item.transform.rotationDeg + delta) % 360;
          if (next > 180) next -= 360;
          if (next <= -180) next += 360;
          editor.updateSelectedTransform({ rotationDeg: next });
        }}
        className="pointer-events-auto flex h-11 w-11 touch-none items-center justify-center rounded-full cursor-grab active:cursor-grabbing sm:h-7 sm:w-7"
      >
        <span className="flex h-4 w-4 items-center justify-center rounded-full border-2 border-[var(--color-accent)] bg-[var(--color-surface)] text-[length:var(--text-micro)] font-bold text-[var(--color-accent)] shadow-sm">
          ↻
        </span>
      </Button>
      <span aria-hidden="true" className="h-3 w-px bg-[var(--color-accent)]" />
    </div>
  );
}
