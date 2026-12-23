'use client';

import type {
  LayoutPlacement,
  MaskBrushMode,
  MaskBrushStroke,
  OperatorOrderFileDto,
  SheetCanvasSpec,
} from '@printdesk/contracts';
import type { SheetRectMm } from '@printdesk/editor-core';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { startCanvasMarqueeOrDeselect } from '../../lib/editor/canvasMarquee';
import type { SheetSourcePreview } from '../../lib/editor/canvasRenderer';
import * as st from '../../lib/editor/editorStateActions';
import { PhotoStageOverlays } from './PhotoStageOverlays';

export interface PhotoStageViewportProps {
  editor: ReturnType<typeof usePhotoEditorState>;
  orderFiles: readonly OperatorOrderFileDto[];
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  canvasSpec: SheetCanvasSpec;
  pageItems: readonly LayoutPlacement[];
  canvasZoom: number;
  imageAspect: number;
  sourcePreview: SheetSourcePreview | null;
  marqueeRect: SheetRectMm | null;
  brushMode: 'off' | MaskBrushMode;
  brushRadiusNorm?: number | undefined;
  disabled: boolean;
  onMarqueeChange: (rect: SheetRectMm | null) => void;
  onContextMenu: (x: number, y: number) => void;
  onCommitBrushStroke?: ((itemId: string, stroke: MaskBrushStroke) => void) | undefined;
  onExitBrush?: (() => void) | undefined;
}

/** Scrollable zoomed paper viewport handling canvas surface marquee, deselect, and overlays. */
export function PhotoStageViewport(props: PhotoStageViewportProps) {
  const { editor, surfaceRef, canvasRef, canvasSpec, pageItems, sourcePreview, disabled } = props;

  return (
    <div
      onPointerDown={(ev) => {
        if (ev.target !== ev.currentTarget || disabled || sourcePreview) return;
        if (editor.cropDraft) {
          editor.finishCrop(true);
          return;
        }
        editor.selectPlacements('none');
      }}
      className="max-h-[70dvh] w-full overflow-auto overscroll-contain px-4 py-8"
    >
      <div
        ref={surfaceRef}
        data-canvas-surface="true"
        style={st.getSheetSurfaceStyle(canvasSpec, props.canvasZoom)}
        onPointerDown={(ev) => {
          if (disabled || sourcePreview) return;
          if (editor.cropDraft) {
            editor.finishCrop(true);
            return;
          }
          startCanvasMarqueeOrDeselect({
            ev,
            surface: surfaceRef.current,
            canvasSpec,
            pageItems,
            initialSelectedIds: editor.selectedIds,
            onPreviewRect: props.onMarqueeChange,
            onSelectIds: (ids) => editor.selectPlacements(ids),
            onClearSelection: () => editor.selectPlacements('none'),
          });
        }}
        onContextMenu={(ev) => {
          ev.preventDefault();
          if (!disabled && !sourcePreview) props.onContextMenu(ev.clientX, ev.clientY);
        }}
        className="relative mx-auto touch-none select-none bg-[var(--color-surface)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--color-border-strong)]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
        <PhotoStageOverlays
          editor={editor}
          orderFiles={props.orderFiles}
          surfaceRef={surfaceRef}
          imageAspect={props.imageAspect}
          sourcePreview={sourcePreview}
          marqueeRect={props.marqueeRect}
          brushMode={props.brushMode}
          brushRadiusNorm={props.brushRadiusNorm}
          disabled={disabled}
          onContextMenu={props.onContextMenu}
          onCommitBrushStroke={props.onCommitBrushStroke}
          onExitBrush={props.onExitBrush}
        />
      </div>
    </div>
  );
}
