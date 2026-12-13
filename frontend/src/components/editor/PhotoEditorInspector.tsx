'use client';

import type { OperatorOrderFileDto } from '@printdesk/contracts';
import type { useEditorAiTools } from '../../hooks/useEditorAiTools';
import { useInspectorSections } from '../../hooks/useInspectorSections';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { LoadedEditorSourceAsset } from '../../lib/editor/imageResourcePool';
import { formatCropSummary, formatPaperSummary } from '../../lib/editor/inspectorSections';
import { Button } from '../ui/Button';
import { DisclosureSection } from '../ui/DisclosureSection';
import { EmptyState } from '../ui/EmptyState';
import { PhotoEditorAdjustPanel } from './PhotoEditorAdjustPanel';
import { PhotoEditorBackgroundPanel } from './PhotoEditorBackgroundPanel';
import { PhotoEditorCropPanel } from './PhotoEditorCropPanel';
import { PhotoEditorSheetPanel } from './PhotoEditorSheetPanel';
import { PhotoSelectionBar } from './PhotoSelectionBar';

export interface PhotoEditorInspectorProps {
  editor: ReturnType<typeof usePhotoEditorState>;
  ai: ReturnType<typeof useEditorAiTools>;
  activeAsset: LoadedEditorSourceAsset | undefined;
  orderFiles?: readonly OperatorOrderFileDto[] | undefined;
  locked: boolean;
}

const emptyNote = (description: string) => (
  <EmptyState bordered={false} description={description} className="py-3 text-xs" />
);

/** Simplified expandable inspector keeping paper summary and selected-photo actions accessible. */
export function PhotoEditorInspector({
  editor,
  ai,
  activeAsset,
  orderFiles = [],
  locked,
}: PhotoEditorInspectorProps) {
  const { sections, toggleSection } = useInspectorSections(() => {
    if (ai.brushMode !== 'off') ai.setBrushMode('off');
  });
  const { activeItem, doc, selectedItems } = editor;
  const cropping = Boolean(editor.cropDraft);
  const bgMode = activeItem?.background?.mode;
  const imgRatio = activeAsset
    ? activeAsset.naturalWidth / Math.max(1, activeAsset.naturalHeight)
    : 1;

  return (
    <aside className="flex min-w-0 flex-col gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2.5 sm:p-3 md:sticky md:top-3 md:max-h-[calc(100dvh-9.5rem)] md:overflow-y-auto">
      <PhotoSelectionBar editor={editor} orderFiles={orderFiles} locked={locked} />
      <DisclosureSection
        title="Paper & Print Layout"
        summary={formatPaperSummary(doc.canvasSpec)}
        open={sections.paper}
        disabled={cropping}
        onOpenChange={(open) => toggleSection('paper', open)}
      >
        <PhotoEditorSheetPanel
          canvasSpec={doc.canvasSpec}
          disabled={locked || cropping}
          arrangeLimited={editor.arrangeLimited}
          onUpdateCanvas={editor.updateCanvasSpec}
          onAutoArrange={editor.autoArrange}
        />
      </DisclosureSection>
      <DisclosureSection
        title="Crop & Resize Photo"
        summary={formatCropSummary(cropping, activeItem)}
        open={sections.crop || cropping}
        onOpenChange={(open) => toggleSection('crop', open)}
      >
        {!activeItem ? (
          emptyNote('Select a photo on the sheet or add one from Order Images.')
        ) : (
          <PhotoEditorCropPanel
            item={activeItem}
            unit={doc.canvasSpec.unit}
            imgRatio={imgRatio}
            disabled={locked || ai.aiBusy}
            onUpdateTransform={editor.updateSelectedTransform}
            onApplyPreset={editor.applyPhotoPreset}
            onToggleAspectLock={editor.toggleCropAspectLock}
            cropDraft={editor.cropDraft?.crop}
            onStartCrop={editor.startCrop}
            onFinishCrop={editor.finishCrop}
            onResetCrop={editor.resetCropDraft}
            onResizePhysical={(axis, mm) => editor.resizeFrameAxis(activeItem, axis, mm)}
            onUpdateFrame={(patch) => editor.updateFrameAppearance(activeItem.id, patch)}
            presetAction={
              !cropping && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={locked || ai.aiBusy}
                  onClick={() => void ai.runPassportFaceAlign()}
                >
                  Passport Face Align
                </Button>
              )
            }
          />
        )}
      </DisclosureSection>
      <DisclosureSection
        title="Photo Enhancement"
        summary={selectedItems.length > 1 ? `${selectedItems.length} selected` : undefined}
        open={sections.adjust}
        disabled={cropping}
        onOpenChange={(open) => toggleSection('adjust', open)}
      >
        {!activeItem ? (
          emptyNote('Select a photo to adjust tone, sharpness, or noise.')
        ) : (
          <PhotoEditorAdjustPanel
            adjustments={activeItem.adjustments}
            selectedCount={selectedItems.length}
            blurScore={activeAsset?.blurScore ?? 100}
            suggestedAutoEnhance={activeAsset?.suggestedAutoEnhance ?? null}
            disabled={locked || cropping}
            onChange={editor.updateSelectedAdjustments}
          />
        )}
      </DisclosureSection>
      <DisclosureSection
        title="Background Removal & Color"
        summary={bgMode && bgMode !== 'original' ? bgMode : undefined}
        open={sections.backdrop || ai.brushMode !== 'off'}
        disabled={cropping}
        onOpenChange={(open) => toggleSection('backdrop', open)}
      >
        {!activeItem ? (
          emptyNote('Select a photo to remove or replace its background.')
        ) : (
          <PhotoEditorBackgroundPanel
            background={activeItem.background}
            ai={ai}
            disabled={locked || cropping}
          />
        )}
      </DisclosureSection>
    </aside>
  );
}
