'use client';

import { useState } from 'react';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { LoadedEditorSourceAsset } from '../../lib/editor/imageResourcePool';
import { Button } from '../ui/Button';
import { PhotoEditorAdjustPanel } from './PhotoEditorAdjustPanel';
import { PhotoEditorCropPanel } from './PhotoEditorCropPanel';
import { PhotoEditorSheetPanel } from './PhotoEditorSheetPanel';

export interface PhotoEditorInspectorProps {
  editor: ReturnType<typeof usePhotoEditorState>;
  activeAsset: LoadedEditorSourceAsset | undefined;
  locked: boolean;
}

/** Tabbed contextual inspector housing Crop/Transform, Tone Adjustments, and Sheet Arrangement. */
export function PhotoEditorInspector({ editor, activeAsset, locked }: PhotoEditorInspectorProps) {
  const [tab, setTab] = useState<'crop' | 'adjust' | 'sheet'>('crop');
  const activeItem = editor.activeItem;

  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3">
      <div className="flex gap-1.5">
        {(['crop', 'adjust', 'sheet'] as const).map((t) => (
          <Button
            key={t}
            variant={tab === t ? 'primary' : 'secondary'}
            onClick={() => setTab(t)}
            className="flex-1 capitalize"
          >
            {t}
          </Button>
        ))}
      </div>
      {tab === 'crop' && activeItem && (
        <PhotoEditorCropPanel
          item={activeItem}
          unit={editor.doc.canvasSpec.unit}
          disabled={locked}
          onUpdateTransform={editor.updateSelectedTransform}
          onResizePhysical={editor.resizeActivePhysical}
        />
      )}
      {tab === 'adjust' && activeItem && (
        <PhotoEditorAdjustPanel
          adjustments={activeItem.adjustments}
          selectedCount={editor.selectedItems.length}
          blurScore={activeAsset?.blurScore ?? 100}
          suggestedAutoEnhance={activeAsset?.suggestedAutoEnhance ?? null}
          disabled={locked}
          onChange={editor.updateSelectedAdjustments}
        />
      )}
      {tab === 'sheet' && (
        <PhotoEditorSheetPanel
          canvasSpec={editor.doc.canvasSpec}
          selectedCount={editor.selectedItems.length}
          clipboardCount={editor.clipboardCount}
          totalItems={editor.doc.items.length}
          disabled={locked}
          onUpdateCanvas={editor.updateCanvasSpec}
          onDuplicate={editor.duplicateSelected}
          onCopy={editor.copySelected}
          onPaste={editor.pasteClipboard}
          onDelete={editor.deleteSelected}
          onReorder={editor.reorderActive}
          onAutoArrange={editor.autoArrange}
        />
      )}
    </div>
  );
}
