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
import { StickyActionFooter } from '../ui/StickyActionFooter';
import { StatusBanner } from '../ui/StatusBanner';
import { Panel } from '../ui/Panel';
import { LoadingState } from '../ui/LoadingState';
import { Button } from '../ui/Button';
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
export function PhotoEditorWorkspace(props: PhotoEditorWorkspaceProps) {
  const expired = isOrderExpired(props.order.expiresAt, props.nowMs);
  const cleanImages = selectEditableOrderImages(props.order.files);
  const vm = usePhotoEditorSession({
    shopId: props.shopId,
    order: props.order,
    initialFiles: props.initialFiles,
    initialLayout: props.initialLayout,
    orderExpired: expired,
    onSaved: props.onSaved,
    onClose: props.onClose,
  });
  const activeAsset = vm.editor.activeItem ? vm.pool.get(vm.editor.activeItem.assetId) : undefined;
  const locked = expired || vm.busyAction !== null || vm.loadingAssets;
  const ai = useEditorAiTools({
    editor: vm.editor,
    pool: vm.pool,
    locked,
    onNotice: vm.setNotice,
  });

  return (
    <Panel className="flex flex-col gap-4">
      <PhotoEditorHeader
        orderNumber={props.order.orderNumber}
        customerName={props.order.customerName}
        expiresAt={props.order.expiresAt}
        nowMs={props.nowMs}
        expired={expired}
        layoutName={vm.layoutName}
        locked={locked}
        canUndo={vm.editor.canUndo}
        canRedo={vm.editor.canRedo}
        beforeMode={vm.editor.beforeMode}
        onNameChange={vm.setLayoutName}
        onUndo={vm.editor.undo}
        onRedo={vm.editor.redo}
        onToggleBefore={vm.editor.toggleBeforeMode}
        onClose={props.onClose}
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
      {vm.loadingAssets ? (
        <LoadingState message="Loading secure customer photos…" />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="lg:col-span-2">
            <PhotoEditorSourceRail
              files={cleanImages}
              printInstructions={props.order.printInstructions}
              expired={locked}
              onAddFile={vm.addFileToSheet}
            />
          </div>
          <div className="lg:col-span-6">
            <PhotoEditorCanvasStage
              editor={vm.editor}
              orderFiles={props.order.files}
              pool={vm.pool}
              workerPool={vm.workerPool}
              assetVersion={vm.assetVersion}
              disabled={locked}
              brushMode={ai.brushMode}
              brushRadiusNorm={ai.brushRadiusNorm}
              onCommitBrushStroke={ai.appendBrushStroke}
            />
          </div>
          <div className="lg:col-span-4">
            <PhotoEditorInspector
              editor={vm.editor}
              ai={ai}
              activeAsset={activeAsset}
              locked={locked}
            />
          </div>
        </div>
      )}
      <StickyActionFooter
        summary={`${vm.editor.doc.items.length} photo(s) · ${vm.editor.doc.canvasSpec.pageCount} page(s)`}
      >
        <Button
          variant="primary"
          disabled={locked}
          onClick={() => void vm.saveAndPrint()}
          className="w-full sm:w-auto"
        >
          {vm.busyAction === 'printing' ? 'Preparing print…' : 'Save & Print'}
        </Button>
        <Button
          variant="secondary"
          disabled={locked}
          onClick={() => void vm.saveAndClose(false)}
          className="w-full sm:w-auto"
        >
          {vm.busyAction === 'saving' ? 'Saving…' : 'Save & Close'}
        </Button>
        {vm.layoutId && (
          <Button
            variant="secondary"
            disabled={locked}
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
