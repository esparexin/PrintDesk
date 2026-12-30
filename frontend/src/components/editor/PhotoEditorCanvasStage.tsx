'use client';

import { useMemo, useRef, useState } from 'react';
import type { MaskBrushMode, MaskBrushStroke, OperatorOrderFileDto } from '@printdesk/contracts';
import type { SheetRectMm } from '@printdesk/editor-core';
import { useCanvasViewportPanZoom } from '../../hooks/useCanvasViewportPanZoom';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { useSheetCanvasPreview } from '../../hooks/useSheetCanvasPreview';
import type { AdjustmentWorkerPool } from '../../lib/editor/adjustmentWorkerClient';
import { resolveStageView } from '../../lib/editor/editorDocHelpers';
import type { EditorImageResourcePool } from '../../lib/editor/imageResourcePool';
import { buildSelectedPhotoMenuItems } from '../../lib/editor/selectedPhotoMenu';
import { ActionMenu } from '../ui/ActionMenu';
import { CanvasZoomControls } from './CanvasZoomControls';
import { PhotoStageViewport } from './PhotoStageViewport';
import { SheetPageTabs } from './SheetPageTabs';

export interface PhotoEditorCanvasStageProps {
  editor: ReturnType<typeof usePhotoEditorState>;
  orderFiles: readonly OperatorOrderFileDto[];
  pool: EditorImageResourcePool;
  workerPool: AdjustmentWorkerPool;
  assetVersion: number;
  disabled: boolean;
  viewport?: ReturnType<typeof useCanvasViewportPanZoom> | undefined;
  brushMode?: 'off' | MaskBrushMode;
  brushRadiusNorm?: number;
  onCommitBrushStroke?: (itemId: string, stroke: MaskBrushStroke) => void;
  onExitBrush?: () => void;
  onRenderError?: (message: string) => void;
}

/** Interactive multi-image sheet stage with auto-fitted paper canvas, pan/zoom, and overlays. */
export function PhotoEditorCanvasStage(props: PhotoEditorCanvasStageProps) {
  const { editor, orderFiles, pool, workerPool, assetVersion, disabled } = props;
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [contextPoint, setContextPoint] = useState<{ x: number; y: number } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<SheetRectMm | null>(null);
  const { canvasSpec, items } = editor.doc;
  const { activePageIndex, beforeMode, activeItem, cropDraft } = editor;
  const pageItems = items.filter((i) => i.pageIndex === activePageIndex);
  const asset = activeItem ? pool.get(activeItem.assetId) : undefined;
  const brushMode = props.brushMode ?? 'off';
  const cropping = Boolean(cropDraft);
  const blocked = beforeMode || disabled;
  const pageItemCount = pageItems.length;
  const { imageAspect, sourcePreview, header } = useMemo(
    () =>
      resolveStageView(
        activeItem,
        asset,
        canvasSpec,
        cropping,
        brushMode,
        blocked,
        pageItemCount,
        activePageIndex,
      ),
    [activeItem, asset, canvasSpec, cropping, brushMode, blocked, pageItemCount, activePageIndex],
  );
  const fallbackViewport = useCanvasViewportPanZoom({
    canvasSpec,
    sourcePreviewActive: Boolean(sourcePreview),
  });
  const viewport = props.viewport ?? fallbackViewport;
  const canvasRef = useSheetCanvasPreview(
    {
      pageIndex: activePageIndex,
      canvasSpec,
      items,
      pool,
      workerPool,
      dpi: 96,
      beforeMode,
      sourcePreview,
      cropDraft,
    },
    assetVersion,
    props.onRenderError,
  );
  const showInlineHeader = !props.viewport || Boolean(sourcePreview) || cropping;

  return (
    <div className="flex h-[46dvh] min-h-[260px] min-w-0 flex-col items-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-1.5 sm:p-2 md:h-full md:min-h-0">
      {showInlineHeader && (
        <div className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 px-1.5 py-1 text-xs text-[var(--color-text-secondary)]">
          <span className="font-medium tabular-nums text-[var(--color-text-primary)]">
            {header.title}
          </span>
          <div className="flex items-center gap-1">
            {header.subtitle && (
              <span className="mr-1 truncate font-medium text-[var(--color-accent)] tabular-nums">
                {header.subtitle}
              </span>
            )}
            {!props.viewport && !sourcePreview && (
              <CanvasZoomControls
                zoom={viewport.zoom}
                onStep={viewport.stepZoom}
                onReset={viewport.fitView}
              />
            )}
          </div>
        </div>
      )}
      <PhotoStageViewport
        editor={editor}
        orderFiles={orderFiles}
        viewportRef={viewport.viewportRef}
        surfaceRef={surfaceRef}
        canvasRef={canvasRef}
        canvasSpec={canvasSpec}
        pageItems={pageItems}
        surfaceStyle={viewport.surfaceStyle}
        pan={viewport.pan}
        isPanActive={viewport.isPanActive}
        isPanning={viewport.isPanning}
        imageAspect={imageAspect}
        sourcePreview={sourcePreview}
        marqueeRect={marqueeRect}
        brushMode={brushMode}
        brushRadiusNorm={props.brushRadiusNorm}
        disabled={disabled}
        onStartPanDrag={viewport.startPanDrag}
        onMarqueeChange={setMarqueeRect}
        onContextMenu={(x, y) => setContextPoint({ x, y })}
        onCommitBrushStroke={props.onCommitBrushStroke}
        onExitBrush={props.onExitBrush}
      />
      <ActionMenu
        label="Photo context menu"
        open={contextPoint !== null}
        anchorPoint={contextPoint}
        onOpenChange={(open) => !open && setContextPoint(null)}
        items={buildSelectedPhotoMenuItems({ editor, locked: disabled, pageItemCount })}
      />
      {!sourcePreview && (
        <div className="shrink-0 pt-1">
          <SheetPageTabs
            pageCount={canvasSpec.pageCount}
            activePageIndex={activePageIndex}
            onSelectPage={editor.setActivePageIndex}
          />
        </div>
      )}
    </div>
  );
}
