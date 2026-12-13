'use client';

import { useState } from 'react';
import type { useEditorAiTools } from '../../hooks/useEditorAiTools';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { LoadedEditorSourceAsset } from '../../lib/editor/imageResourcePool';
import { Button } from '../ui/Button';
import { PhotoEditorAdjustPanel } from './PhotoEditorAdjustPanel';
import { PhotoEditorBackgroundPanel } from './PhotoEditorBackgroundPanel';
import { PhotoEditorCropPanel } from './PhotoEditorCropPanel';
import { PhotoEditorSheetPanel } from './PhotoEditorSheetPanel';

export interface PhotoEditorInspectorProps {
  editor: ReturnType<typeof usePhotoEditorState>;
  ai: ReturnType<typeof useEditorAiTools>;
  activeAsset: LoadedEditorSourceAsset | undefined;
  locked: boolean;
}

/** Tabbed contextual inspector housing Crop/Transform, Tone Adjustments, Backdrop AI, and Sheet controls. */
export function PhotoEditorInspector({
  editor,
  ai,
  activeAsset,
  locked,
}: PhotoEditorInspectorProps) {
  const [tab, setTab] = useState<'crop' | 'adjust' | 'backdrop' | 'sheet'>('crop');
  const activeItem = editor.activeItem;
  const switchTab = (next: 'crop' | 'adjust' | 'backdrop' | 'sheet') => {
    setTab(next);
    if (next !== 'backdrop' && ai.brushMode !== 'off') ai.setBrushMode('off');
  };

  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3">
      <div className="flex flex-wrap gap-1.5">
        {(['crop', 'adjust', 'backdrop', 'sheet'] as const).map((t) => (
          <Button
            key={t}
            variant={tab === t ? 'primary' : 'secondary'}
            onClick={() => switchTab(t)}
            className="flex-1 capitalize"
          >
            {t}
          </Button>
        ))}
      </div>
      {tab === 'crop' && activeItem && (
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={locked || ai.aiBusy !== null}
              onClick={() => void ai.runPassportFaceAlign()}
              className="flex-1"
            >
              {ai.aiBusy === 'face' ? 'Detecting face…' : 'Passport Face Align'}
            </Button>
            {ai.aiBusy === 'face' && (
              <Button variant="secondary" size="sm" onClick={ai.cancelAi}>
                Cancel
              </Button>
            )}
          </div>
          <PhotoEditorCropPanel
            item={activeItem}
            unit={editor.doc.canvasSpec.unit}
            disabled={locked}
            onUpdateTransform={editor.updateSelectedTransform}
            onResizePhysical={editor.resizeActivePhysical}
          />
        </div>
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
      {tab === 'backdrop' && activeItem && (
        <PhotoEditorBackgroundPanel background={activeItem.background} ai={ai} disabled={locked} />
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
