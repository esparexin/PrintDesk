'use client';

import type {
  OperatorOrderDetailDto,
  OperatorOrderFileDto,
  SavedLayoutDetailDto,
} from '@printdesk/contracts';
import { useEditorAiTools } from '../../hooks/useEditorAiTools';
import { usePhotoEditorSession } from '../../hooks/usePhotoEditorSession';
import { isOrderExpired } from '../../lib/operatorOrderState';
import { selectEditableOrderImages } from '../../lib/orderFormatting';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { EditorAiFeedback } from './EditorAiFeedback';
import { PhotoEditorCanvasStage } from './PhotoEditorCanvasStage';
import { PhotoEditorHeader } from './PhotoEditorHeader';
import { PhotoEditorInspector } from './PhotoEditorInspector';
import { PhotoEditorSourceRail } from './PhotoEditorSourceRail';

export interface PhotoEditorWorkspaceProps {
  shopId: string;
  order: OperatorOrderDetailDto;
  initialFiles: readonly OperatorOrderFileDto[];
  initialLayout: SavedLayoutDetailDto | null;
  nowMs: number;
  onSaved: (saved: SavedLayoutDetailDto) => void;
  onClose: () => void;
}

/** Lazy-loaded centralized photo editor and multi-image sheet composer workspace. */
export function PhotoEditorWorkspace({
  shopId,
  order,
  initialFiles,
  initialLayout,
  nowMs,
  onSaved,
  onClose,
}: PhotoEditorWorkspaceProps) {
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
  const notice = expired
    ? {
        tone: 'error' as const,
        message:
          'Order expired. Editor locked, temporary buffers cleared, and saves/printing disabled.',
      }
    : vm.statusNotice;

  return (
    <Panel className="flex flex-col gap-3 p-3 sm:p-4 md:max-h-[calc(100dvh-5.5rem)]">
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
      <div className="flex flex-col gap-3 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain">
        {notice && <StatusBanner tone={notice.tone} message={notice.message} />}
        <EditorAiFeedback ai={ai} locked={locked} />
        {vm.loadingAssets ? (
          <LoadingState message="Loading secure customer photos…" />
        ) : (
          <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-[minmax(0,1fr)_300px] lg:grid-cols-[210px_minmax(0,1fr)_316px] xl:grid-cols-[232px_minmax(0,1fr)_340px]">
            <PhotoEditorSourceRail
              files={cleanImages}
              printInstructions={order.printInstructions}
              expired={locked || cropping}
              onAddFile={vm.addFileToSheet}
            />
            <PhotoEditorCanvasStage
              editor={vm.editor}
              orderFiles={order.files}
              pool={vm.pool}
              workerPool={vm.workerPool}
              assetVersion={vm.assetVersion}
              disabled={locked}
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
    </Panel>
  );
}
