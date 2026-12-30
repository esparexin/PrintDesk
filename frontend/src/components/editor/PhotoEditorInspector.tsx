'use client';

import type { useEditorAiTools } from '../../hooks/useEditorAiTools';
import { useInspectorSections } from '../../hooks/useInspectorSections';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import type { LoadedEditorSourceAsset } from '../../lib/editor/imageResourcePool';
import type { InspectorTabKey } from '../../lib/editor/inspectorSections';
import { EmptyState } from '../ui/EmptyState';
import { TabList, type TabOption } from '../ui/TabList';
import { PhotoEditorAdjustPanel } from './PhotoEditorAdjustPanel';
import { PhotoEditorBackgroundPanel } from './PhotoEditorBackgroundPanel';
import { PhotoEditorCropPanel } from './PhotoEditorCropPanel';

export interface PhotoEditorInspectorProps {
  editor: ReturnType<typeof usePhotoEditorState>;
  ai: ReturnType<typeof useEditorAiTools>;
  activeAsset: LoadedEditorSourceAsset | undefined;
  locked: boolean;
}

const emptyNote = (description: string) => (
  <EmptyState bordered={false} description={description} className="py-4 text-xs" />
);

/** Contextual tabbed inspector organizing Transform, Enhancement, and Background tools cleanly. */
export function PhotoEditorInspector({
  editor,
  ai,
  activeAsset,
  locked,
}: PhotoEditorInspectorProps) {
  const { activeTab, selectTab } = useInspectorSections(() => {
    if (ai.brushMode !== 'off') ai.setBrushMode('off');
  });
  const { activeItem, selectedItems } = editor;
  const cropping = Boolean(editor.cropDraft);
  const currentTab: InspectorTabKey = cropping
    ? 'transform'
    : ai.brushMode !== 'off'
      ? 'background'
      : activeTab;
  const imgRatio = activeAsset
    ? activeAsset.naturalWidth / Math.max(1, activeAsset.naturalHeight)
    : 1;

  const tabs: readonly TabOption<InspectorTabKey>[] = [
    { value: 'transform', label: 'Transform' },
    { value: 'enhancement', label: 'Enhancement', disabled: cropping },
    { value: 'background', label: 'Background', disabled: cropping },
  ];

  return (
    <aside className="flex min-w-0 flex-col rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] md:h-full md:min-h-0">
      <div className="shrink-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-2 rounded-t-[var(--radius-md)]">
        <TabList
          label="Editor tools"
          variant="segmented"
          size="sm"
          items={tabs}
          value={currentTab}
          onChange={selectTab}
          className="grid grid-cols-3"
        />
      </div>
      <div
        role="tabpanel"
        aria-label={tabs.find((t) => t.value === currentTab)?.label ?? 'Transform'}
        className="p-2.5 sm:p-3 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain"
      >
        {currentTab === 'transform' &&
          (!activeItem ? (
            emptyNote('Select a photo on the sheet or add one from Order Images.')
          ) : (
            <PhotoEditorCropPanel
              item={activeItem}
              imgRatio={imgRatio}
              disabled={locked || ai.aiBusy}
              onUpdateTransform={editor.updateSelectedTransform}
              onGestureChange={editor.setGestureActive}
              onApplyPreset={editor.applyPhotoPreset}
              onToggleAspectLock={editor.toggleCropAspectLock}
              cropDraft={
                editor.cropDraft?.itemId === activeItem.id ? editor.cropDraft.crop : undefined
              }
              onStartCrop={editor.startCrop}
              onResetCrop={editor.resetCropDraft}
              onResizePhysical={(axis, mm) =>
                editor.resizeFrameAxis(
                  activeItem,
                  axis,
                  mm,
                  imgRatio *
                    (activeItem.transform.crop.width /
                      Math.max(0.02, activeItem.transform.crop.height)),
                )
              }
              pendingPassportFaces={ai.pendingPassportFaces}
              onAlignPassport={() => void ai.runPassportFaceAlign()}
              onSelectPassportFace={ai.selectPassportFace}
              onCancelPassportFace={ai.cancelPassportFaceSelection}
            />
          ))}

        {currentTab === 'enhancement' &&
          (!activeItem ? (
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
          ))}

        {currentTab === 'background' &&
          (!activeItem ? (
            emptyNote('Select a photo to remove or replace its background.')
          ) : (
            <PhotoEditorBackgroundPanel
              background={activeItem.background}
              ai={ai}
              disabled={locked || cropping}
            />
          ))}
      </div>
    </aside>
  );
}
