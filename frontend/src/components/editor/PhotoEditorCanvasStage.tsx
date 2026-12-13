'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type {
  LayoutPlacement,
  MaskBrushMode,
  MaskBrushStroke,
  OperatorOrderFileDto,
} from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { AdjustmentWorkerPool } from '../../lib/editor/adjustmentWorkerClient';
import * as drag from '../../lib/editor/canvasPointerDrag';
import {
  startSheetStageRender,
  type SheetCropPreviewSession,
} from '../../lib/editor/canvasRenderer';
import * as st from '../../lib/editor/editorStateActions';
import type { EditorImageResourcePool } from '../../lib/editor/imageResourcePool';
import { CropOverlaySvg } from './CropOverlaySvg';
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
  const [cropSession, setCropSession] = useState<SheetCropPreviewSession | null>(null);
  const { canvasSpec, items } = editor.doc;
  const { activePageIndex, beforeMode, activeItem } = editor;
  const pageItems = items.filter((i) => i.pageIndex === activePageIndex);
  const brush = {
    mode: props.brushMode ?? 'off',
    radiusNorm: props.brushRadiusNorm ?? 0.04,
    onCommit: props.onCommitBrushStroke,
  };
  const brushActive = brush.mode !== 'off' && Boolean(brush.onCommit);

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

  const isCropping = Boolean(activeItem && cropSession?.itemId === activeItem.id);
  const a = activeItem ? pool.get(activeItem.assetId) : undefined;
  const cropVisible =
    activeItem && !brushActive && !beforeMode && activeItem.pageIndex === activePageIndex;
  const cropRect = cropVisible ? (isCropping ? cropSession!.fullRect : activeItem) : null;
  const onItemDown = (ev: PointerEvent<HTMLDivElement>, item: LayoutPlacement, sel: boolean) => {
    if (!disabled)
      drag.dispatchCanvasItemPointerDown(ev, surfaceRef.current, item, sel, brush, editor);
  };

  return (
    <div className="flex min-w-0 flex-col items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2.5 sm:p-3.5">
      <div className="flex w-full items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
        <span className="font-medium tabular-nums text-[var(--color-text-primary)]">
          {canvasSpec.presetId.toUpperCase()} · {canvasSpec.widthMm}×{canvasSpec.heightMm} mm
        </span>
        <span className="truncate tabular-nums">
          {activeItem
            ? `Selected ${activeItem.widthMm.toFixed(0)}×${activeItem.heightMm.toFixed(0)} mm`
            : `${pageItems.length} on page ${activePageIndex + 1}`}
        </span>
      </div>
      <div
        ref={surfaceRef}
        data-canvas-surface="true"
        style={st.getSheetSurfaceStyle(canvasSpec)}
        className="relative touch-none select-none overflow-hidden border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
        {editor.snapGuides.map((g, idx) => (
          <div
            key={idx}
            style={st.getSnapGuideStyle(g.axis, g.positionMm, canvasSpec)}
            className={`pointer-events-none absolute bg-[var(--color-accent)] ${g.axis === 'x' ? 'inset-y-0 w-px' : 'inset-x-0 h-px'}`}
          />
        ))}
        {pageItems.map((item) => {
          const selected = editor.selectedIds.includes(item.id);
          const name = orderFiles.find((f) => f.id === item.fileId)?.originalFilename ?? 'Photo';
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              aria-label={`${name} ${item.widthMm}×${item.heightMm}mm`}
              title={`${name} · ${item.widthMm}×${item.heightMm} mm (Page ${item.pageIndex + 1})`}
              onPointerDown={(ev) => onItemDown(ev, item, selected)}
              onKeyDown={(e) => drag.handlePlacementArrowKey(e, item, editor.moveItem)}
              style={st.getPlacementBoxStyle(item, canvasSpec)}
              className={`absolute outline-none ${selected && brushActive ? 'cursor-crosshair' : 'cursor-move'} ${selected ? 'ring-2 ring-[var(--color-accent)]' : 'hover:ring-1 hover:ring-[var(--color-border-strong)]'}`}
            />
          );
        })}
        {activeItem && cropRect && (
          <div
            style={st.getPlacementBoxStyle(cropRect, canvasSpec)}
            className="pointer-events-none absolute"
          >
            <CropOverlaySvg
              item={activeItem}
              surfaceRef={surfaceRef}
              imgRatio={a ? a.naturalWidth / Math.max(1, a.naturalHeight) : 1}
              disabled={disabled}
              isCropping={isCropping}
              editor={editor}
              onCropSessionChange={setCropSession}
            />
          </div>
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
