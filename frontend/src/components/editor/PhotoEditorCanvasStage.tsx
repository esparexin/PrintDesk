'use client';

import { useEffect, useRef } from 'react';
import type { MaskBrushMode, MaskBrushStroke, OperatorOrderFileDto } from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { AdjustmentWorkerPool } from '../../lib/editor/adjustmentWorkerClient';
import {
  dispatchCanvasItemPointerDown,
  getPlacementBoxStyle,
  handlePlacementArrowKey,
} from '../../lib/editor/canvasPointerDrag';
import { renderSheetPageCanvas } from '../../lib/editor/canvasRenderer';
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
}

/** Interactive multi-image sheet canvas with 9-point freeform crop handles and page selector. */
export function PhotoEditorCanvasStage({
  editor,
  orderFiles,
  pool,
  workerPool,
  assetVersion,
  disabled,
  brushMode = 'off',
  brushRadiusNorm = 0.04,
  onCommitBrushStroke,
}: PhotoEditorCanvasStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const { canvasSpec, items } = editor.doc;
  const pageItems = items.filter((i) => i.pageIndex === editor.activePageIndex);
  const brushActive = brushMode !== 'off' && Boolean(onCommitBrushStroke);

  useEffect(() => {
    if (!canvasRef.current) return;
    const ctrl = new AbortController();
    void renderSheetPageCanvas({
      targetCanvas: canvasRef.current,
      pageIndex: editor.activePageIndex,
      canvasSpec,
      items,
      pool,
      workerPool,
      dpi: 96,
      beforeMode: editor.beforeMode,
      signal: ctrl.signal,
    }).catch(() => undefined);
    return () => ctrl.abort();
  }, [
    assetVersion,
    canvasSpec,
    editor.activePageIndex,
    editor.beforeMode,
    items,
    pool,
    workerPool,
  ]);

  return (
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2 sm:p-4">
      <div
        ref={surfaceRef}
        style={{ aspectRatio: `${canvasSpec.widthMm} / ${canvasSpec.heightMm}` }}
        className="relative max-h-[540px] w-full max-w-[460px] touch-none select-none overflow-hidden border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
        {editor.snapGuides.map((g, idx) => (
          <div
            key={idx}
            style={
              g.axis === 'x'
                ? { left: `${(g.positionMm / canvasSpec.widthMm) * 100}%` }
                : { top: `${(g.positionMm / canvasSpec.heightMm) * 100}%` }
            }
            className={`pointer-events-none absolute bg-[var(--color-accent)] ${g.axis === 'x' ? 'inset-y-0 w-px' : 'inset-x-0 h-px'}`}
          />
        ))}
        {pageItems.map((item) => {
          const isSelected = editor.selectedIds.includes(item.id);
          const srcFile = orderFiles.find((f) => f.id === item.fileId);
          const asset = pool.get(item.assetId);
          const imgRatio = asset ? asset.naturalWidth / Math.max(1, asset.naturalHeight) : 1;
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              aria-label={`${srcFile?.originalFilename ?? 'Photo'} ${item.widthMm}×${item.heightMm}mm`}
              title={`${srcFile?.originalFilename ?? 'Photo'} · ${item.widthMm}×${item.heightMm} mm (Page ${item.pageIndex + 1})`}
              onPointerDown={(ev) => {
                if (!disabled && surfaceRef.current) {
                  dispatchCanvasItemPointerDown({
                    ev,
                    surface: surfaceRef.current,
                    item,
                    canvasSpec,
                    isSelected,
                    brushMode,
                    brushRadiusNorm,
                    onCommitBrushStroke,
                    onSelect: editor.selectPlacement,
                    onMoveItem: editor.moveItem,
                    onClearGuides: editor.clearGuides,
                  });
                }
              }}
              onKeyDown={(e) => handlePlacementArrowKey(e.key, item, editor.moveItem)}
              style={getPlacementBoxStyle(item, canvasSpec)}
              className={`absolute outline-none ${isSelected && brushActive ? 'cursor-crosshair' : 'cursor-move'} ${isSelected ? 'ring-2 ring-[var(--color-accent)]' : 'hover:ring-1 hover:ring-[var(--color-border-strong)]'}`}
            >
              {editor.activeItem?.id === item.id && !brushActive && (
                <CropOverlaySvg
                  item={item}
                  canvasSpec={canvasSpec}
                  surfaceRef={surfaceRef}
                  imgRatio={imgRatio}
                  disabled={disabled}
                  onDragCrop={editor.dragActiveCrop}
                />
              )}
            </div>
          );
        })}
      </div>

      <SheetPageTabs
        pageCount={canvasSpec.pageCount}
        activePageIndex={editor.activePageIndex}
        onSelectPage={editor.setActivePageIndex}
      />
    </div>
  );
}
