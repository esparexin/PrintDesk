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
import { PhotoEditorSaveFooter } from './PhotoEditorSaveFooter';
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
  const expired = isOrderExpired(order.expiresAt, nowMs);
  const cleanImages = selectEditableOrderImages(order.files);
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
    <Panel className="flex flex-col gap-3 p-3 sm:p-4">
      <PhotoEditorHeader
        orderNumber={order.orderNumber}
        customerName={order.customerName}
        expiresAt={order.expiresAt}
        nowMs={nowMs}
        expired={expired}
        layoutName={vm.layoutName}
        hasUnsavedChanges={vm.hasUnsavedChanges}
        locked={locked || cropping}
        canUndo={vm.editor.canUndo}
        canRedo={vm.editor.canRedo}
        beforeMode={vm.editor.beforeMode}
        onNameChange={vm.setLayoutName}
        onUndo={vm.editor.undo}
        onRedo={vm.editor.redo}
        onToggleBefore={vm.editor.toggleBeforeMode}
        onClose={onClose}
      />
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
            orderFiles={order.files}
            locked={locked}
          />
        </div>
      )}
      <PhotoEditorSaveFooter
        itemCount={vm.editor.doc.items.length}
        pageCount={vm.editor.doc.canvasSpec.pageCount}
        busyAction={vm.busyAction}
        disabled={locked || cropping || vm.editor.doc.items.length === 0}
        hasLayoutId={Boolean(vm.layoutId)}
        onSaveAndPrint={() => void vm.saveAndPrint()}
        onSaveAndClose={() => void vm.saveAndClose(false)}
        onSaveAsNew={() => void vm.saveAndClose(true)}
      />
    </Panel>
  );
}
