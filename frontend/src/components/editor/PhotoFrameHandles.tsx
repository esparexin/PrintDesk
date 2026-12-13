'use client';

import type { LayoutPlacement } from '@printdesk/contracts';
import type { CropHandle, SheetRectMm } from '@printdesk/editor-core';
import {
  dragPhotoFrame,
  PHOTO_RESIZE_HANDLES,
  type PhotoResizeHandle,
} from '@printdesk/print-engine';
import type { PointerEvent } from 'react';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import {
  handleArrowKey,
  startCanvasCropDrag,
  startSheetFrameDrag,
} from '../../lib/editor/canvasPointerDrag';
import { getPlacementBoxStyle } from '../../lib/editor/editorStateActions';
import { Button } from '../ui/Button';

const cursors: Record<CropHandle, string> = {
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

interface PhotoFrameHandlesProps {
  item: LayoutPlacement;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  cropSource: SheetRectMm | null;
  imageAspect: number;
  disabled: boolean;
  editor: ReturnType<typeof usePhotoEditorState>;
}

export function PhotoFrameHandles({
  item,
  surfaceRef,
  cropSource,
  imageAspect,
  disabled,
  editor,
}: PhotoFrameHandlesProps) {
  const { canvasSpec } = editor.doc;
  const crop = editor.cropDraft?.crop ?? item.transform.crop;
  const cropping = cropSource !== null;
  const rect = cropping ? cropSource : item;
  const cropStyle = {
    left: `${crop.x * 100}%`,
    top: `${crop.y * 100}%`,
    width: `${crop.width * 100}%`,
    height: `${crop.height * 100}%`,
  };
  const handles = Object.entries(PHOTO_RESIZE_HANDLES) as Entries;
  const overlayHandles = cropping ? [...handles, ['center', [0, 0]] as const] : handles;
  const edit = (handle: CropHandle, dx: number, dy: number, gesture = false) => {
    if (cropping) {
      editor.dragCropDraft(handle, dx, dy, imageAspect);
    } else if (handle !== 'center') {
      const frame = dragPhotoFrame(
        item,
        handle,
        dx,
        dy,
        canvasSpec,
        Boolean(item.resizeAspectLocked),
      );
      editor.resizePlacement(item.id, frame, gesture);
    }
  };
  const start = (ev: PointerEvent<HTMLButtonElement>, handle: CropHandle) => {
    const surface = surfaceRef.current;
    if (!surface || !ev.isPrimary || ev.button !== 0) return;
    ev.stopPropagation();
    if (!cropping) editor.setGestureActive(true);
    const onFinish = () => editor.setGestureActive(false);
    const onDrag = (dx: number, dy: number) => edit(handle, dx, dy, true);
    if (cropping) {
      startCanvasCropDrag({
        ev,
        surface,
        canvasSpec,
        fullRect: rect,
        onDragCrop: onDrag,
        onEndCrop: () => undefined,
      });
    } else {
      startSheetFrameDrag({ ev, surface, canvasSpec, onDrag, onFinish });
    }
  };
  return (
    <div className="pointer-events-none absolute" style={getPlacementBoxStyle(rect, canvasSpec)}>
      {cropping && (
        <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute shadow-[0_0_0_100vmax_rgba(0,0,0,0.55)]" style={cropStyle} />
        </div>
      )}
      <div
        className={
          cropping
            ? 'absolute border border-dashed border-[var(--color-accent)] ring-1 ring-white/90'
            : 'absolute inset-0'
        }
        style={cropping ? cropStyle : undefined}
      >
        {overlayHandles.map(([handle, [x, y]]) => (
          <Button
            variant="canvas"
            key={handle}
            aria-label={`${cropping ? 'Crop' : 'Resize'} handle ${handle}`}
            aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
            disabled={disabled}
            style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%` }}
            onPointerDown={(ev) => start(ev, handle)}
            onKeyDown={(ev) => {
              if (cropping && (ev.key === 'Enter' || ev.key === 'Escape')) {
                ev.preventDefault();
                editor.finishCrop(ev.key === 'Enter');
                return;
              }
              handleArrowKey(
                ev,
                cropping ? (ev.shiftKey ? 0.05 : 0.01) : ev.shiftKey ? 5 : 1,
                (dx, dy) => edit(handle, dx, dy),
              );
            }}
            className={`pointer-events-auto flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full sm:h-7 sm:w-7 ${cursors[handle]}`}
          >
            <span className="h-3 w-3 rounded-full border-2 border-[var(--color-accent)] bg-white shadow-sm" />
          </Button>
        ))}
      </div>
    </div>
  );
}

type Entries = [PhotoResizeHandle, (typeof PHOTO_RESIZE_HANDLES)[PhotoResizeHandle]][];
