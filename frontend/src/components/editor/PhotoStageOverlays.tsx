'use client';

import type { MaskBrushMode, MaskBrushStroke, OperatorOrderFileDto } from '@printdesk/contracts';
import type { SheetRectMm } from '@printdesk/editor-core';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { SheetSourcePreview } from '../../lib/editor/canvasRenderer';
import * as st from '../../lib/editor/editorStateActions';
import { PhotoFrameHandles } from './PhotoFrameHandles';
import { PhotoPlacementTarget } from './PhotoPlacementTarget';
import { SourceBrushTarget } from './SourceBrushTarget';

/** Interactive sheet overlays: snap guides, marquee rect, placements, crop/resize/rotate handles, and brush. */
export function PhotoStageOverlays({
  editor,
  orderFiles,
  surfaceRef,
  imageAspect,
  sourcePreview,
  marqueeRect,
  brushMode,
  brushRadiusNorm,
  disabled,
  onContextMenu,
  onCommitBrushStroke,
  onExitBrush,
}: {
  editor: ReturnType<typeof usePhotoEditorState>;
  orderFiles: readonly OperatorOrderFileDto[];
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  imageAspect: number;
  sourcePreview: SheetSourcePreview | null;
  marqueeRect?: SheetRectMm | null | undefined;
  brushMode: 'off' | MaskBrushMode;
  brushRadiusNorm?: number | undefined;
  disabled: boolean;
  onContextMenu: (x: number, y: number) => void;
  onCommitBrushStroke?: ((itemId: string, stroke: MaskBrushStroke) => void) | undefined;
  onExitBrush?: (() => void) | undefined;
}) {
  const { canvasSpec, items } = editor.doc;
  const { activePageIndex, beforeMode, activeItem, cropDraft, selectedItems } = editor;
  const pageItems = items.filter((i) => i.pageIndex === activePageIndex);

  return (
    <>
      {editor.snapGuides.map((g, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          data-snap-guide={g.axis}
          style={st.getSnapGuideStyle(g.axis, g.positionMm, canvasSpec)}
          className={`pointer-events-none absolute z-30 border-[var(--color-accent)] ${g.axis === 'x' ? 'inset-y-0 w-0 border-l border-dashed' : 'inset-x-0 h-0 border-t border-dashed'}`}
        />
      ))}
      {marqueeRect && (
        <div
          aria-hidden="true"
          data-marquee-rect="true"
          style={st.getPlacementBoxStyle(marqueeRect, canvasSpec)}
          className="pointer-events-none absolute z-30 border border-[var(--color-accent)] bg-[var(--color-accent)]/15"
        />
      )}
      {!sourcePreview &&
        pageItems.map((item) => {
          if (cropDraft?.itemId === item.id) return null;
          return (
            <PhotoPlacementTarget
              key={item.id}
              item={item}
              name={orderFiles.find((f) => f.id === item.fileId)?.originalFilename ?? 'Photo'}
              editor={editor}
              surfaceRef={surfaceRef}
              disabled={disabled || Boolean(cropDraft)}
              onContextMenu={onContextMenu}
            />
          );
        })}
      {activeItem &&
        selectedItems.length === 1 &&
        !beforeMode &&
        !disabled &&
        sourcePreview?.tool !== 'brush' && (
          <PhotoFrameHandles
            item={activeItem}
            surfaceRef={surfaceRef}
            imageAspect={imageAspect}
            disabled={disabled}
            editor={editor}
          />
        )}
      {activeItem && sourcePreview?.tool === 'brush' && brushMode !== 'off' && (
        <SourceBrushTarget
          rect={sourcePreview.fullRect}
          canvasSpec={canvasSpec}
          mode={brushMode}
          radius={brushRadiusNorm}
          onStroke={(stroke) => onCommitBrushStroke?.(activeItem.id, stroke)}
          onExitBrush={onExitBrush}
        />
      )}
    </>
  );
}
