'use client';

import { useDirectOrderPrint } from '../../hooks/useDirectOrderPrint';
import { useLegalAgreements } from '../../hooks/useLegalAgreements';
import { useOperatorOrderView } from '../../hooks/useOperatorOrderView';
import { useOperatorOrders } from '../../hooks/useOperatorOrders';
import { LazyPhotoEditorWorkspace } from '../editor/LazyPhotoEditor';
import { AgreementGatePanel } from '../legal/AgreementGatePanel';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { OrderDetailPanel } from './OrderDetailPanel';
import { OrderQueueFilters } from './OrderQueueFilters';
import { OrderQueueList } from './OrderQueueList';
import { ProtectedDocumentPreviewDialog } from './ProtectedDocumentPreviewDialog';

/** Primary operational Print Requests workspace combining live SSE queue, direct print, and lazy editor. */
export function OperatorOrdersWorkspace({
  shopId,
  isActiveTab = true,
}: {
  shopId: string;
  isActiveTab?: boolean;
}) {
  const agreements = useLegalAgreements({ shopId, enabled: Boolean(shopId) });
  const agreementsReady = Boolean(agreements.status && !agreements.status.requiresAcceptance);
  const vm = useOperatorOrders(shopId, isActiveTab, agreementsReady);
  const activeOrder = vm.selectedOrder;
  const view = useOperatorOrderView({
    activeOrder,
    selectedOrderId: vm.selectedOrderId,
    selectedFileIds: vm.selectedFileIds,
    downloadActor: vm.downloadActor,
    nowMs: vm.nowMs,
    selectOrder: vm.selectOrder,
    clearSelection: vm.clearSelection,
  });
  const directPrint = useDirectOrderPrint(shopId, activeOrder, vm.selectedFileIds, view.expired);

  if (agreements.loading && !agreements.status) return <LoadingState message="Loading print requests…" />;
  if (agreements.loadError && !agreements.status) return <StatusBanner tone="error" message={agreements.loadError} />;
  if (agreements.status?.requiresAcceptance) {
    return (
      <AgreementGatePanel
        status={agreements.status}
        busy={agreements.busy}
        error={agreements.error}
        onAccept={agreements.acceptAllRequired}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {vm.actionBanner && (
        <StatusBanner tone={vm.actionBanner.tone} message={vm.actionBanner.message} />
      )}
      {view.isEditing && activeOrder ? (
        <LazyPhotoEditorWorkspace
          key={`ed:${activeOrder.shopId}:${activeOrder.id}:${view.editorKey}`}
          shopId={shopId}
          order={activeOrder}
          initialFiles={view.editFiles}
          initialLayout={view.initialLayout}
          nowMs={vm.nowMs}
          onSaved={() => undefined}
          onClose={view.closeEditor}
        />
      ) : (
        <>
          <div className={view.showingMobileDetail ? 'hidden lg:block' : 'block'}>
            <OrderQueueFilters
              searchInput={vm.searchInput}
              activeQuery={vm.filter.q}
              activeStatus={vm.filter.status}
              sseState={vm.sseState}
              loading={vm.loadingList}
              onSearchInputChange={vm.setSearchInput}
              onSearchSubmit={vm.submitSearch}
              onClearSearch={vm.clearSearch}
              onStatusChange={vm.setStatusFilter}
              onRefresh={vm.refreshAll}
            />
          </div>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <div
              className={`lg:col-span-6 ${view.showingMobileDetail ? 'hidden lg:block' : 'block'}`}
            >
              <OrderQueueList
                items={vm.orders}
                pagination={vm.pagination}
                filter={vm.filter}
                selectedOrderId={vm.selectedOrderId}
                loading={vm.loadingList}
                error={vm.listError}
                nowMs={vm.nowMs}
                onSelectOrder={view.handleSelectOrder}
                onPageChange={vm.goToPage}
                onRetry={vm.refreshAll}
                onResetFilters={vm.resetFilters}
              />
            </div>
            <div
              className={`lg:sticky lg:top-3 lg:col-span-6 ${view.showingMobileDetail ? 'block' : 'hidden lg:block'}`}
            >
              <OrderDetailPanel
                order={activeOrder}
                selectedFileIds={vm.selectedFileIds}
                loading={vm.loadingDetail}
                mutatingStatus={vm.mutatingStatus}
                error={vm.detailError}
                nowMs={vm.nowMs}
                downloadActor={vm.downloadActor}
                panelRef={view.detailPanelRef}
                getFileStreamUrl={vm.getFileStreamUrl}
                getFileDownloadUrl={vm.getFileDownloadUrl}
                onBackToQueue={view.handleBackToQueue}
                onRetryDetail={() => vm.selectedOrderId && void vm.selectOrder(vm.selectedOrderId)}
                onEditFile={(file) => view.openEditor(undefined, [file])}
                onPrintFile={(file) => void directPrint.triggerPrintFile(file.id)}
                onOpenFile={view.openPreview}
                onToggleFile={vm.toggleFileSelection}
                onToggleAllFiles={vm.toggleAllEligibleFiles}
                onStatusTransition={(status) => void vm.updateStatus(status)}
                printing={directPrint.printing}
                printingFileId={directPrint.printingFileId}
                printError={directPrint.printError}
                onOpenPrint={() => void directPrint.triggerPrintSelected()}
                onOpenEditor={(layout) => view.openEditor(layout)}
              />
            </div>
          </div>
          {activeOrder && (
            <ProtectedDocumentPreviewDialog
              shopId={activeOrder.shopId}
              orderId={activeOrder.id}
              order={activeOrder}
              file={view.previewFile}
              expired={view.expired}
              nowMs={vm.nowMs}
              downloadActor={vm.downloadActor}
              getFileDownloadUrl={vm.getFileDownloadUrl}
              onEditFile={(file) => view.openEditor(undefined, [file])}
              onClose={view.closePreview}
            />
          )}
        </>
      )}
    </div>
  );
}
