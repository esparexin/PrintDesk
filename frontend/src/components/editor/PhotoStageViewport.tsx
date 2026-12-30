'use client';

import type {
  LayoutPlacement,
  MaskBrushMode,
  MaskBrushStroke,
  OperatorOrderFileDto,
  SheetCanvasSpec,
} from '@printdesk/contracts';
import type { SheetRectMm } from '@printdesk/editor-core';
import type { useCanvasViewportPanZoom } from '../../hooks/useCanvasViewportPanZoom';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { startCanvasMarqueeOrDeselect } from '../../lib/editor/canvasMarquee';
import type { SheetSourcePreview } from '../../lib/editor/canvasRenderer';
import { PhotoStageOverlays } from './PhotoStageOverlays';

export interface PhotoStageViewportProps {
  editor: ReturnType<typeof usePhotoEditorState>;
  orderFiles: readonly OperatorOrderFileDto[];
  viewport: ReturnType<typeof useCanvasViewportPanZoom>;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  canvasSpec: SheetCanvasSpec;
  pageItems: readonly LayoutPlacement[];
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

/** Auto-fitted paper viewport supporting scrollbar-free pan, zoom, marquee, and overlays. */
export function PhotoStageViewport({
  editor,
  orderFiles,
  viewport,
  surfaceRef,
  canvasRef,
  canvasSpec,
  pageItems,
  imageAspect,
  sourcePreview,
  marqueeRect,
  brushMode,
  brushRadiusNorm,
  disabled,
  onMarqueeChange,
  onContextMenu,
  onCommitBrushStroke,
  onExitBrush,
}: PhotoStageViewportProps) {
  const { viewportRef, surfaceStyle, pan, isPanActive, isPanning, startPanDrag } = viewport;
  const panActive = isPanActive && !sourcePreview;

  const handleBackdropTap = () => {
    if (disabled || sourcePreview) return;
    if (editor.cropDraft) {
      editor.finishCrop(true);
      return;
    }
    editor.selectPlacements('none');
  };

  return (
    <div
      ref={viewportRef}
      onPointerDown={(ev) => {
        if (panActive || ev.button === 1) {
          ev.preventDefault();
          startPanDrag(ev);
          return;
        }
        if (ev.target !== ev.currentTarget) return;
        startPanDrag(ev, handleBackdropTap);
      }}
      className={`relative flex min-h-0 w-full flex-1 items-center justify-center overflow-clip p-3 overscroll-contain ${
        isPanning ? 'cursor-grabbing' : panActive ? 'cursor-grab' : ''
      }`}
    >
      <div
        ref={surfaceRef}
        data-canvas-surface="true"
        style={{
          ...surfaceStyle,
          transform:
            pan.x !== 0 || pan.y !== 0 ? `translate3d(${pan.x}px, ${pan.y}px, 0)` : undefined,
        }}
        onPointerDown={(ev) => {
          if (panActive || ev.button === 1 || disabled || sourcePreview) return;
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
            onPreviewRect: onMarqueeChange,
            onSelectIds: (ids) => editor.selectPlacements(ids),
            onClearSelection: () => editor.selectPlacements('none'),
          });
        }}
        onContextMenu={(ev) => {
          ev.preventDefault();
          if (!disabled && !sourcePreview && !panActive) onContextMenu(ev.clientX, ev.clientY);
        }}
        className="relative shrink-0 touch-none select-none bg-[var(--color-surface)] shadow-[var(--shadow-md)] ring-1 ring-[var(--color-border-strong)]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
        <div className={panActive ? 'pointer-events-none' : undefined}>
          <PhotoStageOverlays
            editor={editor}
            orderFiles={orderFiles}
            surfaceRef={surfaceRef}
            imageAspect={imageAspect}
            sourcePreview={sourcePreview}
            marqueeRect={marqueeRect}
            brushMode={brushMode}
            brushRadiusNorm={brushRadiusNorm}
            disabled={disabled}
            onContextMenu={onContextMenu}
            onCommitBrushStroke={onCommitBrushStroke}
            onExitBrush={onExitBrush}
          />
        </div>
      </div>
    </div>
  );
}
