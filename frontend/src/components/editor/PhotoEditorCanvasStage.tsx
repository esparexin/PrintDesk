'use client';

import { useMemo, useRef, useState } from 'react';
import type { MaskBrushMode, MaskBrushStroke, OperatorOrderFileDto } from '@printdesk/contracts';
import type { SheetRectMm } from '@printdesk/editor-core';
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
  brushMode?: 'off' | MaskBrushMode;
  brushRadiusNorm?: number;
  onCommitBrushStroke?: (itemId: string, stroke: MaskBrushStroke) => void;
  onExitBrush?: () => void;
  onRenderError?: (message: string) => void;
}

/** Interactive multi-image sheet canvas with 9-point freeform crop handles, context menu, and pages. */
export function PhotoEditorCanvasStage(props: PhotoEditorCanvasStageProps) {
  const { editor, orderFiles, pool, workerPool, assetVersion, disabled } = props;
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [contextPoint, setContextPoint] = useState<{ x: number; y: number } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<SheetRectMm | null>(null);
  const [canvasZoom, setCanvasZoom] = useState(1);
  const stepZoom = (delta: number) =>
    setCanvasZoom((z) => Math.min(2.5, Math.max(0.5, Number((z + delta).toFixed(2)))));
  const { canvasSpec, items } = editor.doc;
  const { activePageIndex, beforeMode, activeItem } = editor;
  const pageItems = items.filter((i) => i.pageIndex === activePageIndex);
  const asset = activeItem ? pool.get(activeItem.assetId) : undefined;
  const brushMode = props.brushMode ?? 'off';
  const { imageAspect, sourcePreview, header } = useMemo(
    () =>
      resolveStageView(
        activeItem,
        asset,
        canvasSpec,
        Boolean(editor.cropModeItemId),
        brushMode,
        beforeMode || disabled,
        pageItems.length,
        activePageIndex,
      ),
    [
      activeItem,
      asset,
      canvasSpec,
      editor.cropModeItemId,
      brushMode,
      beforeMode,
      disabled,
      pageItems.length,
      activePageIndex,
    ],
  );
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
      cropDraft: editor.cropDraft,
    },
    assetVersion,
    props.onRenderError,
  );

  return (
    <div className="flex min-w-0 flex-col items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2.5 sm:p-3.5 md:sticky md:top-20">
      <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
        <span className="font-medium tabular-nums text-[var(--color-text-primary)]">
          {header.title}
        </span>
        <div className="flex items-center gap-1">
          {header.subtitle && <span className="mr-1 truncate tabular-nums">{header.subtitle}</span>}
          {!sourcePreview && (
            <CanvasZoomControls
              zoom={canvasZoom}
              onStep={stepZoom}
              onReset={() => setCanvasZoom(1)}
            />
          )}
        </div>
      </div>
      <PhotoStageViewport
        editor={editor}
        orderFiles={orderFiles}
        surfaceRef={surfaceRef}
        canvasRef={canvasRef}
        canvasSpec={canvasSpec}
        pageItems={pageItems}
        canvasZoom={canvasZoom}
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
