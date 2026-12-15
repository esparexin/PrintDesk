'use client';

import type { LayoutPlacement } from '@printdesk/contracts';
import {
  dragTransformedPhotoFrame,
  PHOTO_RESIZE_HANDLES,
  type PhotoResizeHandle,
} from '@printdesk/print-engine';
import type { PointerEvent } from 'react';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { handleArrowKey, startSheetFrameDrag } from '../../lib/editor/canvasPointerDrag';
import { getPlacementBoxStyle } from '../../lib/editor/editorStateActions';
import { PhotoCornerEdgeHandle } from './PhotoCornerEdgeHandle';
import { PhotoInlineCropOverlay } from './PhotoInlineCropOverlay';
import { PhotoRotationHandle } from './PhotoRotationHandle';

interface PhotoFrameHandlesProps {
  item: LayoutPlacement;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  imageAspect: number;
  disabled: boolean;
  editor: ReturnType<typeof usePhotoEditorState>;
}

type Entries = [PhotoResizeHandle, (typeof PHOTO_RESIZE_HANDLES)[PhotoResizeHandle]][];
const HANDLES = Object.entries(PHOTO_RESIZE_HANDLES) as Entries;

/** Renders proportional 8-handle resize frame + rotation handle, or in-place 8-handle crop overlay. */
export function PhotoFrameHandles({
  item,
  surfaceRef,
  imageAspect,
  disabled,
  editor,
}: PhotoFrameHandlesProps) {
  if (editor.cropModeItemId === item.id) {
    const activeCrop =
      editor.cropDraft?.itemId === item.id ? editor.cropDraft.crop : item.transform.crop;
    return (
      <PhotoInlineCropOverlay
        item={item}
        crop={activeCrop}
        surfaceRef={surfaceRef}
        imageAspect={imageAspect}
        disabled={disabled}
        editor={editor}
      />
    );
  }

  const { canvasSpec } = editor.doc;
  const rotateFrame = item.imageFit !== 'fill';
  const rotationDeg = rotateFrame ? item.transform.rotationDeg : 0;
  const croppedAspect =
    imageAspect * (item.transform.crop.width / Math.max(0.02, item.transform.crop.height));

  const applyResize = (handle: PhotoResizeHandle, dx: number, dy: number, gesture = false) => {
    const frame = dragTransformedPhotoFrame(item, handle, dx, dy, rotationDeg, true, croppedAspect);
    editor.resizePlacement(item.id, frame, gesture);
  };

  const startResize = (ev: PointerEvent<HTMLButtonElement>, handle: PhotoResizeHandle) => {
    const surface = surfaceRef.current;
    if (!surface || !ev.isPrimary || ev.button !== 0) return;
    ev.stopPropagation();
    editor.setGestureActive(true);
    startSheetFrameDrag({
      ev,
      surface,
      canvasSpec,
      onDrag: (dx, dy) => applyResize(handle, dx, dy, true),
      onFinish: () => editor.setGestureActive(false),
    });
  };

  return (
    <div
      className="pointer-events-none absolute"
      style={{
        ...getPlacementBoxStyle(item, canvasSpec),
        transform: rotationDeg ? `rotate(${rotationDeg}deg)` : undefined,
      }}
    >
      <PhotoRotationHandle
        item={item}
        surfaceRef={surfaceRef}
        canvasSpec={canvasSpec}
        disabled={disabled}
        editor={editor}
      />
      {HANDLES.map(([handle, coords]) => (
        <PhotoCornerEdgeHandle
          key={handle}
          handle={handle}
          coords={coords}
          kind="Resize"
          rotationDeg={rotationDeg}
          disabled={disabled}
          onPointerDown={(ev) => startResize(ev, handle)}
          onKeyDown={(ev) =>
            handleArrowKey(ev, ev.shiftKey ? 5 : 1, (dx, dy) => applyResize(handle, dx, dy))
          }
        />
      ))}
    </div>
  );
}
