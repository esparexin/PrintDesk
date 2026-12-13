'use client';

import { useState } from 'react';
import { sizePhotoFrame } from '@printdesk/print-engine';
import type { useEditorAiTools } from '../../hooks/useEditorAiTools';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { LoadedEditorSourceAsset } from '../../lib/editor/imageResourcePool';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { TabList } from '../ui/TabList';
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
    <aside className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2.5 sm:p-3 lg:sticky lg:top-3 lg:max-h-[calc(100dvh-9.5rem)] lg:overflow-y-auto">
      <TabList
        label="Photo editor tools"
        variant="segmented"
        size="sm"
        value={tab}
        onChange={switchTab}
        items={[
          { value: 'crop', label: 'Photo' },
          { value: 'adjust', label: 'Adjust', disabled: Boolean(editor.cropDraft) },
          { value: 'backdrop', label: 'Backdrop', disabled: Boolean(editor.cropDraft) },
          { value: 'sheet', label: 'Sheet', disabled: Boolean(editor.cropDraft) },
        ]}
        className="grid grid-cols-4"
      />
      {tab !== 'sheet' && !activeItem ? (
        <EmptyState
          bordered={false}
          description="Select a photo on the sheet or add one from Order Images to edit crop, tone, or backdrop."
          className="py-4 text-xs"
        />
      ) : null}
      {tab === 'crop' && activeItem && (
        <div className="flex flex-col gap-3">
          {!editor.cropDraft && (
            <Button
              variant="secondary"
              size="sm"
              disabled={locked || ai.aiBusy}
              onClick={() => void ai.runPassportFaceAlign()}
            >
              Passport Face Align
            </Button>
          )}
          <PhotoEditorCropPanel
            item={activeItem}
            unit={editor.doc.canvasSpec.unit}
            imgRatio={
              activeAsset ? activeAsset.naturalWidth / Math.max(1, activeAsset.naturalHeight) : 1
            }
            disabled={locked || ai.aiBusy}
            onUpdateTransform={editor.updateSelectedTransform}
            onApplyPreset={editor.applyPhotoPreset}
            onToggleAspectLock={editor.toggleCropAspectLock}
            cropDraft={editor.cropDraft?.crop}
            onStartCrop={editor.startCrop}
            onFinishCrop={editor.finishCrop}
            onResetCrop={editor.resetCropDraft}
            onResizePhysical={(axis, mm) => {
              const size = sizePhotoFrame(
                activeItem,
                axis,
                mm,
                editor.doc.canvasSpec,
                Boolean(activeItem.resizeAspectLocked),
              );
              editor.resizePlacement(activeItem.id, { ...activeItem, ...size });
            }}
            onUpdateFrame={(patch) => editor.updateFrameAppearance(activeItem.id, patch)}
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
          arrangeLimited={editor.arrangeLimited}
        />
      )}
    </aside>
  );
}
