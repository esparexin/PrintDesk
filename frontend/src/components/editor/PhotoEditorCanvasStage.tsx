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
import { StageFallbackHeader } from './CanvasZoomControls';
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
  const { imageAspect, sourcePreview, header } = useMemo(
    () =>
      resolveStageView(
        activeItem,
        asset,
        canvasSpec,
        cropping,
        brushMode,
        beforeMode || disabled,
        pageItems.length,
        activePageIndex,
      ),
    [
      activeItem,
      asset,
      canvasSpec,
      cropping,
      brushMode,
      beforeMode,
      disabled,
      pageItems.length,
      activePageIndex,
    ],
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
  const overlayPill =
    props.viewport && (sourcePreview ? header.title : cropping ? header.subtitle : null);

  return (
    <div className="relative flex h-[46dvh] min-h-[260px] min-w-0 flex-col items-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-1.5 sm:p-2 md:h-full md:min-h-0">
      {!props.viewport && (
        <StageFallbackHeader
          title={header.title}
          subtitle={header.subtitle}
          showZoom={!sourcePreview}
          zoom={viewport.zoom}
          onStepZoom={viewport.stepZoom}
          onResetZoom={viewport.fitView}
        />
      )}
      {overlayPill && (
        <span className="pointer-events-none absolute top-2 left-2 z-20 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface)]/95 px-2.5 py-0.5 text-xs font-medium text-[var(--color-accent)] shadow-[var(--shadow-sm)]">
          {overlayPill}
        </span>
      )}
      <PhotoStageViewport
        editor={editor}
        orderFiles={orderFiles}
        viewport={viewport}
        surfaceRef={surfaceRef}
        canvasRef={canvasRef}
        canvasSpec={canvasSpec}
        pageItems={pageItems}
        imageAspect={imageAspect}
        sourcePreview={sourcePreview}
        marqueeRect={marqueeRect}
        brushMode={brushMode}
        brushRadiusNorm={props.brushRadiusNorm}
        disabled={disabled}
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
        items={buildSelectedPhotoMenuItems({
          editor,
          locked: disabled,
          pageItemCount: pageItems.length,
        })}
      />
      {!sourcePreview && (
        <SheetPageTabs
          pageCount={canvasSpec.pageCount}
          activePageIndex={activePageIndex}
          onSelectPage={editor.setActivePageIndex}
        />
      )}
    </div>
  );
}
