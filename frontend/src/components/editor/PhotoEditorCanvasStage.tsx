'use client';

import { useMemo, useRef } from 'react';
import { fitSourceToSheet } from '@printdesk/editor-core';
import type { MaskBrushMode, MaskBrushStroke, OperatorOrderFileDto } from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { AdjustmentWorkerPool } from '../../lib/editor/adjustmentWorkerClient';
import { useSheetCanvasPreview } from '../../hooks/useSheetCanvasPreview';
import type { SheetSourcePreview } from '../../lib/editor/canvasRenderer';
import * as st from '../../lib/editor/editorStateActions';
import type { EditorImageResourcePool } from '../../lib/editor/imageResourcePool';
import { SourceBrushTarget } from './SourceBrushTarget';
import { PhotoImageBounds } from './PhotoImageBounds';
import { PhotoFrameHandles } from './PhotoFrameHandles';
import { PhotoPlacementTarget } from './PhotoPlacementTarget';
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
  onRenderError?: (message: string) => void;
}

/** Interactive multi-image sheet canvas with 9-point freeform crop handles and page selector. */
export function PhotoEditorCanvasStage(props: PhotoEditorCanvasStageProps) {
  const { editor, orderFiles, pool, workerPool, assetVersion, disabled } = props;
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const { canvasSpec, items } = editor.doc;
  const { activePageIndex, beforeMode, activeItem } = editor;
  const pageItems = items.filter((i) => i.pageIndex === activePageIndex);
  const asset = activeItem ? pool.get(activeItem.assetId) : undefined;
  const imageAspect = asset ? asset.naturalWidth / asset.naturalHeight : 1;
  const brushMode = props.brushMode ?? 'off';
  const brushActive =
    brushMode !== 'off' && activeItem?.background && activeItem.background.mode !== 'original';
  const tool = editor.cropDraft ? 'crop' : brushActive ? 'brush' : null;
  const sourceId = asset && !beforeMode && !disabled && tool ? activeItem?.id : undefined;
  const sourcePreview = useMemo<SheetSourcePreview | null>(() => {
    if (!sourceId || !tool) return null;
    return {
      itemId: sourceId,
      tool,
      fullRect: fitSourceToSheet(imageAspect, canvasSpec.widthMm, canvasSpec.heightMm),
    };
  }, [sourceId, tool, imageAspect, canvasSpec]);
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
    },
    assetVersion,
    props.onRenderError,
  );

  return (
    <div className="flex min-w-0 flex-col items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2.5 sm:p-3.5">
      <div className="flex w-full items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
        <span className="font-medium tabular-nums text-[var(--color-text-primary)]">
          {sourcePreview
            ? sourcePreview.tool === 'crop'
              ? 'Crop source photo'
              : 'Refine background on source photo'
            : `${canvasSpec.widthMm}×${canvasSpec.heightMm} mm sheet`}
        </span>
        <span className="truncate tabular-nums">
          {sourcePreview
            ? null
            : activeItem
              ? `Selected ${activeItem.widthMm}×${activeItem.heightMm} mm`
              : `${pageItems.length} on page ${activePageIndex + 1}`}
        </span>
      </div>
      <div
        ref={surfaceRef}
        data-canvas-surface="true"
        style={st.getSheetSurfaceStyle(canvasSpec)}
        className="relative touch-none select-none ring-1 ring-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
        {editor.snapGuides.map((g, idx) => (
          <div
            key={idx}
            style={st.getSnapGuideStyle(g.axis, g.positionMm, canvasSpec)}
            className={`pointer-events-none absolute bg-[var(--color-accent)] ${g.axis === 'x' ? 'inset-y-0 w-px' : 'inset-x-0 h-px'}`}
          />
        ))}
        {!sourcePreview &&
          pageItems.map((item) => (
            <PhotoPlacementTarget
              key={item.id}
              item={item}
              name={orderFiles.find((f) => f.id === item.fileId)?.originalFilename ?? 'Photo'}
              editor={editor}
              surfaceRef={surfaceRef}
              disabled={disabled}
            />
          ))}
        {activeItem && asset && !sourcePreview && !beforeMode && !disabled && (
          <PhotoImageBounds
            item={activeItem}
            canvasSpec={canvasSpec}
            source={{ width: asset.naturalWidth, height: asset.naturalHeight }}
          />
        )}
        {activeItem && !beforeMode && !disabled && sourcePreview?.tool !== 'brush' && (
          <PhotoFrameHandles
            item={activeItem}
            surfaceRef={surfaceRef}
            cropSource={sourcePreview?.fullRect ?? null}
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
            radius={props.brushRadiusNorm}
            onStroke={(stroke) => props.onCommitBrushStroke?.(activeItem.id, stroke)}
          />
        )}
      </div>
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
