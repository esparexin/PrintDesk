'use client';

import { useState } from 'react';
import type { useCanvasViewportPanZoom } from '../../hooks/useCanvasViewportPanZoom';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { buildSheetAlignMenuItems } from '../../lib/editor/selectedPhotoMenu';
import { ActionMenu } from '../ui/ActionMenu';
import { Button } from '../ui/Button';
import { CanvasZoomControls } from './CanvasZoomControls';
import { PhotoEditorSheetPanel } from './PhotoEditorSheetPanel';

export interface PhotoEditorToolbarProps {
  editor: ReturnType<typeof usePhotoEditorState>;
  viewport: Pick<
    ReturnType<typeof useCanvasViewportPanZoom>,
    'zoom' | 'panMode' | 'stepZoom' | 'fitView' | 'togglePanMode'
  >;
  locked: boolean;
  cropping: boolean;
  sourcePreviewActive: boolean;
  onFitToPaper: () => void;
}

/** Sticky centralized primary editing toolbar for paper, alignment, Fit to Paper, and display view. */
export function PhotoEditorToolbar({
  editor,
  viewport,
  locked,
  cropping,
  sourcePreviewActive,
  onFitToPaper,
}: PhotoEditorToolbarProps) {
  const [alignOpen, setAlignOpen] = useState(false);
  const { canvasSpec, items } = editor.doc;
  const { activePageIndex, selectedItems } = editor;
  const pageItemCount = items.filter((i) => i.pageIndex === activePageIndex).length;
  const sheetDisabled = locked || cropping;
  const photoDisabled = sheetDisabled || sourcePreviewActive || selectedItems.length === 0;
  const pageSuffix =
    canvasSpec.pageCount > 1 ? ` · Pg ${activePageIndex + 1}/${canvasSpec.pageCount}` : '';

  return (
    <div
      role="toolbar"
      aria-label="Primary editing toolbar"
      data-editor-sticky-toolbar="true"
      className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-3 py-1.5 sm:px-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <PhotoEditorSheetPanel
          canvasSpec={canvasSpec}
          disabled={sheetDisabled}
          onUpdateCanvas={editor.updateCanvasSpec}
        />
        <span className="hidden text-xs font-medium tabular-nums text-[var(--color-text-secondary)] xl:inline">
          {canvasSpec.widthMm}×{canvasSpec.heightMm} mm sheet{pageSuffix}
        </span>
        <span
          aria-hidden="true"
          className="hidden h-5 w-px bg-[var(--color-border-subtle)] sm:inline-block"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={photoDisabled}
            title="Scale selected photo to fit the paper without cropping or distortion"
            onClick={onFitToPaper}
          >
            Fit to Paper
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={photoDisabled}
            title="Center selected photo on paper"
            onClick={() => editor.alignSelected('center')}
          >
            Center
          </Button>
          <ActionMenu
            label="Align selection"
            triggerLabel="Align"
            align="left"
            disabled={photoDisabled}
            open={alignOpen}
            onOpenChange={setAlignOpen}
            items={buildSheetAlignMenuItems(editor, selectedItems.length === 1, pageItemCount)}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {!sourcePreviewActive && (
          <CanvasZoomControls
            zoom={viewport.zoom}
            onStep={viewport.stepZoom}
            onReset={viewport.fitView}
          />
        )}
        <Button
          variant="secondary"
          size="sm"
          disabled={sourcePreviewActive}
          title="Fit paper inside the workspace view (display zoom only)"
          onClick={viewport.fitView}
        >
          Fit View
        </Button>
        <Button
          variant={viewport.panMode ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={viewport.panMode}
          disabled={sourcePreviewActive}
          title="Pan zoomed canvas (or hold Space and drag)"
          onClick={viewport.togglePanMode}
        >
          Pan
        </Button>
      </div>
    </div>
  );
}
