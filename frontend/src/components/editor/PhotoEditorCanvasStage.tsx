'use client';

import { useEffect, useRef } from 'react';
import type { MaskBrushMode, MaskBrushStroke, OperatorOrderFileDto } from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { AdjustmentWorkerPool } from '../../lib/editor/adjustmentWorkerClient';
import * as drag from '../../lib/editor/canvasPointerDrag';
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
export function PhotoEditorCanvasStage(props: PhotoEditorCanvasStageProps) {
  const { editor, orderFiles, pool, workerPool, assetVersion, disabled } = props;
  const brushMode = props.brushMode ?? 'off';
  const brushRadiusNorm = props.brushRadiusNorm ?? 0.04;
  const onCommitBrushStroke = props.onCommitBrushStroke;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const { canvasSpec, items } = editor.doc;
  const { activePageIndex, beforeMode, activeItem } = editor;
  const pageItems = items.filter((i) => i.pageIndex === activePageIndex);
  const brushActive = brushMode !== 'off' && Boolean(onCommitBrushStroke);

  useEffect(() => {
    if (!canvasRef.current) return;
    const ctrl = new AbortController();
    void renderSheetPageCanvas({
      targetCanvas: canvasRef.current,
      pageIndex: activePageIndex,
      canvasSpec,
      items,
      pool,
      workerPool,
      dpi: 96,
      beforeMode,
      signal: ctrl.signal,
    }).catch(() => undefined);
    return () => ctrl.abort();
  }, [assetVersion, canvasSpec, activePageIndex, beforeMode, items, pool, workerPool]);

  const activeAsset = activeItem ? pool.get(activeItem.assetId) : undefined;
  const activeRatio = activeAsset
    ? activeAsset.naturalWidth / Math.max(1, activeAsset.naturalHeight)
    : 1;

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
        style={{
          aspectRatio: `${canvasSpec.widthMm} / ${canvasSpec.heightMm}`,
          width: `min(100%, 600px, calc(66dvh * ${(canvasSpec.widthMm / Math.max(1, canvasSpec.heightMm)).toFixed(4)}))`,
        }}
        className="relative touch-none select-none overflow-hidden border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
        {editor.snapGuides.map((g, idx) => (
          <div
            key={idx}
            style={{
              [g.axis === 'x' ? 'left' : 'top']:
                `${(g.positionMm / (g.axis === 'x' ? canvasSpec.widthMm : canvasSpec.heightMm)) * 100}%`,
            }}
            className={`pointer-events-none absolute bg-[var(--color-accent)] ${g.axis === 'x' ? 'inset-y-0 w-px' : 'inset-x-0 h-px'}`}
          />
        ))}
        {pageItems.map((item) => {
          const isSelected = editor.selectedIds.includes(item.id);
          const srcFile = orderFiles.find((f) => f.id === item.fileId);
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              aria-label={`${srcFile?.originalFilename ?? 'Photo'} ${item.widthMm}×${item.heightMm}mm`}
              title={`${srcFile?.originalFilename ?? 'Photo'} · ${item.widthMm}×${item.heightMm} mm (Page ${item.pageIndex + 1})`}
              onPointerDown={(ev) =>
                !disabled &&
                surfaceRef.current &&
                drag.dispatchCanvasItemPointerDown({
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
                })
              }
              onKeyDown={(e) => drag.handlePlacementArrowKey(e.key, item, editor.moveItem)}
              style={drag.getPlacementBoxStyle(item, canvasSpec)}
              className={`absolute outline-none ${isSelected && brushActive ? 'cursor-crosshair' : 'cursor-move'} ${isSelected ? 'ring-2 ring-[var(--color-accent)]' : 'hover:ring-1 hover:ring-[var(--color-border-strong)]'}`}
            />
          );
        })}
        {activeItem && !brushActive && activeItem.pageIndex === activePageIndex && (
          <div
            style={drag.getPlacementBoxStyle(activeItem, canvasSpec)}
            className="pointer-events-none absolute"
          >
            <CropOverlaySvg
              item={activeItem}
              canvasSpec={canvasSpec}
              surfaceRef={surfaceRef}
              imgRatio={activeRatio}
              disabled={disabled}
              onDragCrop={editor.dragActiveCrop}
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
