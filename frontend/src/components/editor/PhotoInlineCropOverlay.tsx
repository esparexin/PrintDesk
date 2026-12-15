'use client';

import type { LayoutPlacement, NormalizedCropRect } from '@printdesk/contracts';
import { computeInlineCropFullSourceRect, type CropHandle } from '@printdesk/editor-core';
import { PHOTO_RESIZE_HANDLES, type PhotoResizeHandle } from '@printdesk/print-engine';
import type { PointerEvent } from 'react';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { handleArrowKey, startCanvasCropDrag } from '../../lib/editor/canvasPointerDrag';
import { mapVisualCropHandle } from '../../lib/editor/canvasRotationDrag';
import { getPlacementBoxStyle } from '../../lib/editor/editorStateActions';
import { PhotoCornerEdgeHandle } from './PhotoCornerEdgeHandle';

export interface PhotoInlineCropOverlayProps {
  item: LayoutPlacement;
  crop: NormalizedCropRect;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  imageAspect: number;
  disabled: boolean;
  editor: ReturnType<typeof usePhotoEditorState>;
}

const HANDLE_ENTRIES = Object.entries(PHOTO_RESIZE_HANDLES) as [
  PhotoResizeHandle,
  (typeof PHOTO_RESIZE_HANDLES)[PhotoResizeHandle],
][];

/** In-place rotated/flipped eight-handle crop box with draggable interior directly over the sheet. */
export function PhotoInlineCropOverlay({
  item,
  crop,
  surfaceRef,
  imageAspect,
  disabled,
  editor,
}: PhotoInlineCropOverlayProps) {
  const { canvasSpec } = editor.doc;
  const { rotationDeg, flipX, flipY } = item.transform;
  const fullRect = computeInlineCropFullSourceRect(item, item.transform.crop, {
    rotationDeg,
    flipX,
    flipY,
  });

  const visualX = flipX ? 1 - crop.x - crop.width : crop.x;
  const visualY = flipY ? 1 - crop.y - crop.height : crop.y;
  const cropBoxStyle = {
    left: `${visualX * 100}%`,
    top: `${visualY * 100}%`,
    width: `${crop.width * 100}%`,
    height: `${crop.height * 100}%`,
  };

  const applyEdit = (
    handle: CropHandle,
    dx: number,
    dy: number,
    baseCrop?: NormalizedCropRect,
    asGesture = false,
  ) =>
    editor.dragCropDraft(
      mapVisualCropHandle(handle, flipX, flipY),
      dx,
      dy,
      imageAspect,
      baseCrop,
      asGesture,
    );

  const startDrag = (ev: PointerEvent<HTMLElement>, handle: CropHandle) => {
    const surface = surfaceRef.current;
    if (!surface || !ev.isPrimary || ev.button !== 0 || disabled) return;
    ev.stopPropagation();
    const startCrop = crop;
    editor.setGestureActive(true);
    startCanvasCropDrag({
      ev,
      surface,
      canvasSpec,
      fullRect,
      rotationDeg,
      flipX,
      flipY,
      onDragCrop: (dx, dy) => applyEdit(handle, dx, dy, startCrop, true),
      onEndCrop: (reason) => {
        if (reason === 'escape') editor.finishCrop(false);
        else editor.endCropDragGesture(reason === 'cancel');
      },
    });
  };

  const onHandleKeyDown = (ev: React.KeyboardEvent, handle: CropHandle) => {
    if (ev.key === 'Enter' || ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      editor.finishCrop(ev.key === 'Enter');
      return;
    }
    handleArrowKey(ev, ev.shiftKey ? 0.05 : 0.01, (dx, dy) =>
      applyEdit(handle, flipX ? -dx : dx, flipY ? -dy : dy),
    );
  };

  return (
    <div
      className="pointer-events-none absolute"
      style={{
        ...getPlacementBoxStyle(fullRect, canvasSpec),
        transform: rotationDeg ? `rotate(${rotationDeg}deg)` : undefined,
      }}
    >
      <div
        role="region"
        aria-label="Crop area interior"
        tabIndex={0}
        onPointerDown={(ev) => startDrag(ev, 'center')}
        onKeyDown={(ev) => onHandleKeyDown(ev, 'center')}
        style={cropBoxStyle}
        className="pointer-events-auto absolute touch-none cursor-grab border-2 border-dashed border-[var(--color-accent)] ring-1 ring-white/90 active:cursor-grabbing"
      >
        {HANDLE_ENTRIES.map(([handle, coords]) => (
          <PhotoCornerEdgeHandle
            key={handle}
            handle={handle}
            coords={coords}
            kind="Crop"
            rotationDeg={rotationDeg}
            disabled={disabled}
            extraKeyShortcuts="Enter Escape"
            onPointerDown={(ev) => startDrag(ev, handle)}
            onKeyDown={(ev) => onHandleKeyDown(ev, handle)}
          />
        ))}
      </div>
    </div>
  );
}
