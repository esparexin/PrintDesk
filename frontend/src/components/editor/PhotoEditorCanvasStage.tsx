'use client';

import { useEffect, useMemo, useRef } from 'react';
import { computeImageFitSize } from '@printdesk/editor-core';
import type { MaskBrushMode, MaskBrushStroke, OperatorOrderFileDto } from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { AdjustmentWorkerPool } from '../../lib/editor/adjustmentWorkerClient';
import {
  startSheetStageRender,
  type SheetCropPreviewSession,
} from '../../lib/editor/canvasRenderer';
import * as st from '../../lib/editor/editorStateActions';
import type { EditorImageResourcePool } from '../../lib/editor/imageResourcePool';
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
  onCommitBrushStroke?: (stroke: MaskBrushStroke) => void;
  onRenderError?: (message: string) => void;
}

/** Interactive multi-image sheet canvas with 9-point freeform crop handles and page selector. */
export function PhotoEditorCanvasStage(props: PhotoEditorCanvasStageProps) {
  const { editor, orderFiles, pool, workerPool, assetVersion, disabled } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const errRef = useRef(props.onRenderError);
  useEffect(() => void (errRef.current = props.onRenderError), [props.onRenderError]);
  const { canvasSpec, items } = editor.doc;
  const { activePageIndex, beforeMode, activeItem } = editor;
  const pageItems = items.filter((i) => i.pageIndex === activePageIndex);
  const brush = {
    mode: props.brushMode ?? 'off',
    radiusNorm: props.brushRadiusNorm ?? 0.04,
    onCommit: props.onCommitBrushStroke,
  };
  const brushActive = brush.mode !== 'off' && Boolean(brush.onCommit);

  const asset = activeItem ? pool.get(activeItem.assetId) : undefined;
  const imageAspect = asset ? asset.naturalWidth / asset.naturalHeight : 1;
  const toolItem =
    activeItem?.pageIndex === activePageIndex && !brushActive && !beforeMode && !disabled
      ? activeItem
      : null;
  const cropId = editor.cropMode && asset ? toolItem?.id : undefined;
  const cropSession = useMemo<SheetCropPreviewSession | null>(() => {
    if (!cropId) return null;
    const { widthMm, heightMm } = canvasSpec;
    const size = computeImageFitSize(
      { width: imageAspect, height: 1 },
      { width: widthMm, height: heightMm },
      'fit',
    );
    return {
      itemId: cropId,
      fullRect: {
        xMm: (widthMm - size.width) / 2,
        yMm: (heightMm - size.height) / 2,
        widthMm: size.width,
        heightMm: size.height,
      },
    };
  }, [cropId, imageAspect, canvasSpec]);

  useEffect(() => {
    if (!canvasRef.current) return;
    return startSheetStageRender(
      {
        targetCanvas: canvasRef.current,
        pageIndex: activePageIndex,
        canvasSpec,
        items,
        pool,
        workerPool,
        dpi: 96,
        beforeMode,
        cropPreview: cropSession,
      },
      (msg) => errRef.current?.(msg),
    );
  }, [assetVersion, canvasSpec, activePageIndex, beforeMode, cropSession, items, pool, workerPool]);

  return (
    <div className="flex min-w-0 flex-col items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2.5 sm:p-3.5">
      <div className="flex w-full items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
        <span className="font-medium tabular-nums text-[var(--color-text-primary)]">
          {canvasSpec.presetId.toUpperCase()} · {canvasSpec.widthMm}×{canvasSpec.heightMm} mm
        </span>
        <span className="truncate tabular-nums">
          {activeItem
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
        {!cropSession &&
          pageItems.map((item) => (
            <PhotoPlacementTarget
              key={item.id}
              item={item}
              name={orderFiles.find((f) => f.id === item.fileId)?.originalFilename ?? 'Photo'}
              editor={editor}
              brush={brush}
              surfaceRef={surfaceRef}
              disabled={disabled}
            />
          ))}
        {toolItem && (
          <PhotoFrameHandles
            item={toolItem}
            surfaceRef={surfaceRef}
            cropSource={cropSession?.fullRect ?? null}
            imageAspect={imageAspect}
            disabled={disabled}
            editor={editor}
          />
        )}
      </div>
      <SheetPageTabs
        pageCount={canvasSpec.pageCount}
        activePageIndex={activePageIndex}
        onSelectPage={editor.setActivePageIndex}
      />
    </div>
  );
}
