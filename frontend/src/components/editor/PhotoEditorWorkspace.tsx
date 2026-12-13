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
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { StickyActionFooter } from '../ui/StickyActionFooter';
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
        locked={locked || Boolean(vm.editor.cropDraft)}
        canUndo={vm.editor.canUndo}
        canRedo={vm.editor.canRedo}
        beforeMode={vm.editor.beforeMode}
        onNameChange={vm.setLayoutName}
        onUndo={vm.editor.undo}
        onRedo={vm.editor.redo}
        onToggleBefore={vm.editor.toggleBeforeMode}
        onClose={onClose}
      />
      {expired && (
        <StatusBanner
          tone="error"
          message="Order expired. Editor locked, temporary buffers cleared, and saves/printing disabled."
        />
      )}
      {vm.statusNotice && (
        <StatusBanner tone={vm.statusNotice.tone} message={vm.statusNotice.message} />
      )}
      <EditorAiFeedback ai={ai} locked={locked} />
      {vm.loadingAssets ? (
        <LoadingState message="Loading secure customer photos…" />
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[210px_minmax(0,1fr)_316px] xl:grid-cols-[232px_minmax(0,1fr)_340px]">
          <PhotoEditorSourceRail
            files={cleanImages}
            printInstructions={order.printInstructions}
            expired={locked || Boolean(vm.editor.cropDraft)}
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
      <StickyActionFooter
        summary={`${vm.editor.doc.items.length} photo(s) · ${vm.editor.doc.canvasSpec.pageCount} page(s)`}
      >
        <Button
          variant="primary"
          disabled={locked || Boolean(vm.editor.cropDraft) || vm.editor.doc.items.length === 0}
          onClick={() => void vm.saveAndPrint()}
          className="w-full sm:w-auto"
        >
          {vm.busyAction === 'printing' ? 'Preparing print…' : 'Save & Print'}
        </Button>
        <Button
          variant="secondary"
          disabled={locked || Boolean(vm.editor.cropDraft) || vm.editor.doc.items.length === 0}
          onClick={() => void vm.saveAndClose(false)}
          className="w-full sm:w-auto"
        >
          {vm.busyAction === 'saving' ? 'Saving…' : 'Save & Close'}
        </Button>
        {vm.layoutId && (
          <Button
            variant="secondary"
            disabled={locked || Boolean(vm.editor.cropDraft) || vm.editor.doc.items.length === 0}
            onClick={() => void vm.saveAndClose(true)}
            className="w-full sm:w-auto"
          >
            Save as New
          </Button>
        )}
      </StickyActionFooter>
    </Panel>
  );
}
