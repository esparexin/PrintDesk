'use client';

import { useEffect } from 'react';
import type {
  OperatorOrderDetailDto,
  OperatorOrderFileDto,
  SavedLayoutDetailDto,
} from '@printdesk/contracts';
import { useCanvasViewportPanZoom } from '../../hooks/useCanvasViewportPanZoom';
import { useEditorAiTools } from '../../hooks/useEditorAiTools';
import { usePhotoEditorSession } from '../../hooks/usePhotoEditorSession';
import { lockEditorDocumentScroll } from '../../lib/editor/editorPlacementMoves';
import { isOrderExpired } from '../../lib/operatorOrderState';
import { selectEditableOrderImages } from '../../lib/orderFormatting';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { EditorAiFeedback } from './EditorAiFeedback';
import { PhotoEditorCanvasStage } from './PhotoEditorCanvasStage';
import { PhotoEditorHeader } from './PhotoEditorHeader';
import { PhotoEditorInspector } from './PhotoEditorInspector';
import { PhotoEditorSourceRail } from './PhotoEditorSourceRail';
import { PhotoEditorToolbar } from './PhotoEditorToolbar';

export interface PhotoEditorWorkspaceProps {
  shopId: string;
  order: OperatorOrderDetailDto;
  initialFiles: readonly OperatorOrderFileDto[];
  initialLayout: SavedLayoutDetailDto | null;
  nowMs: number;
  onSaved: (saved: SavedLayoutDetailDto) => void;
  onClose: () => void;
}

/** Full-viewport responsive photo editor and multi-image print sheet composer workspace. */
export function PhotoEditorWorkspace(props: PhotoEditorWorkspaceProps) {
  const { shopId, order, initialFiles, initialLayout, nowMs, onSaved, onClose } = props;
  const expired =
    isOrderExpired(order.expiresAt, nowMs) || order.storageCleanupStatus === 'VERIFIED';
  const cleanImages = selectEditableOrderImages(order.files, undefined, expired);
  const vm = usePhotoEditorSession({
    shopId,
    order,
    initialFiles,
    initialLayout,
    orderExpired: expired,
    onSaved,
    onClose,
  });
  const activeAsset = vm.editor.activeItem ? vm.pool.get(vm.editor.activeItem.assetId) : undefined;
  const locked = expired || vm.busyAction !== null || vm.loadingAssets;
  const ai = useEditorAiTools({ editor: vm.editor, pool: vm.pool, locked, notices: vm });
  const cropping = Boolean(vm.editor.cropDraft);
  const bgMode = vm.editor.activeItem?.background?.mode;
  const brushActive = ai.brushMode !== 'off' && Boolean(bgMode && bgMode !== 'original');
  const viewport = useCanvasViewportPanZoom({
    canvasSpec: vm.editor.doc.canvasSpec,
    sourcePreviewActive: brushActive && !locked && !vm.editor.beforeMode,
  });

  useEffect(() => lockEditorDocumentScroll(), []);

  const notice = expired
    ? {
        tone: 'error' as const,
        message:
          'Order expired. Editor locked, temporary buffers cleared, and saves/printing disabled.',
      }
    : vm.statusNotice;

  return (
    <section
      aria-label="Photo editor workspace"
      data-editor-workspace="full-viewport"
      className="fixed inset-0 z-[var(--z-sticky-header)] flex h-dvh w-full flex-col overflow-hidden bg-[var(--color-canvas)]"
    >
      <PhotoEditorHeader
        orderNumber={order.orderNumber}
        customerName={order.customerName}
        expiresAt={order.expiresAt}
        nowMs={nowMs}
        expired={expired}
        layoutName={vm.layoutName}
        hasUnsavedChanges={vm.hasUnsavedChanges}
        locked={locked || cropping}
        beforeMode={vm.editor.beforeMode}
        busyAction={vm.busyAction}
        saveDisabled={locked || vm.editor.doc.items.length === 0}
        hasLayoutId={Boolean(vm.layoutId)}
        onNameChange={vm.setLayoutName}
        onToggleBefore={vm.editor.toggleBeforeMode}
        onSaveAndPrint={() => void vm.saveAndPrint()}
        onSaveAndClose={() => void vm.saveAndClose(false)}
        onSaveAsNew={() => void vm.saveAndClose(true)}
        onClose={onClose}
      />
      <PhotoEditorToolbar
        editor={vm.editor}
        viewport={viewport}
        locked={locked}
        cropping={cropping}
        sourcePreviewActive={brushActive}
        onFitToPaper={() => vm.editor.fitSelectedToPaper((id) => vm.pool.get(id))}
      />
      {(notice || ai.feedback) && (
        <div className="flex shrink-0 flex-col gap-2 px-3 pt-2 sm:px-4">
          {notice && <StatusBanner tone={notice.tone} message={notice.message} />}
          <EditorAiFeedback ai={ai} locked={locked} />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-3 md:overflow-hidden">
        {vm.loadingAssets ? (
          <LoadingState message="Loading secure customer photos…" />
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-2.5 md:h-full md:min-h-0 md:grid-cols-[minmax(0,1fr)_288px] md:grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[176px_minmax(0,1fr)_312px] lg:grid-rows-1 xl:grid-cols-[192px_minmax(0,1fr)_336px]">
            <PhotoEditorSourceRail
              files={cleanImages}
              printInstructions={order.printInstructions}
              expired={locked || cropping}
              getThumbnailUrl={(assetId) => vm.pool.getThumbnailUrl(assetId)}
              onAddFile={vm.addFileToSheet}
            />
            <PhotoEditorCanvasStage
              editor={vm.editor}
              orderFiles={order.files}
              pool={vm.pool}
              workerPool={vm.workerPool}
              assetVersion={vm.assetVersion}
              disabled={locked}
              viewport={viewport}
              brushMode={ai.brushMode}
              brushRadiusNorm={ai.brushRadiusNorm}
              onCommitBrushStroke={ai.appendBrushStroke}
              onExitBrush={() => ai.setBrushMode('off')}
              onRenderError={(msg) => vm.setNotice('error', msg)}
            />
            <PhotoEditorInspector
              editor={vm.editor}
              ai={ai}
              activeAsset={activeAsset}
              locked={locked}
            />
          </div>
        )}
      </div>
    </section>
  );
}
