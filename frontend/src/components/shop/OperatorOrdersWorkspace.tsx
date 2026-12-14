'use client';

import { useRef, useState } from 'react';
import type { OperatorOrderFileDto, SavedLayoutDetailDto } from '@printdesk/contracts';
import { useDirectOrderPrint } from '../../hooks/useDirectOrderPrint';
import { useOperatorOrders } from '../../hooks/useOperatorOrders';
import { isOrderExpired } from '../../lib/operatorOrderState';
import { selectEditableOrderImages } from '../../lib/orderFormatting';
import { LazyPhotoEditorWorkspace } from '../editor/LazyPhotoEditor';
import { StatusBanner } from '../ui/StatusBanner';
import { OrderDetailPanel } from './OrderDetailPanel';
import { OrderQueueFilters } from './OrderQueueFilters';
import { OrderQueueList } from './OrderQueueList';
import { ProtectedDocumentPreviewDialog } from './ProtectedDocumentPreviewDialog';

const scrollWindowY = (top = 0) =>
  typeof window !== 'undefined' && window.scrollTo({ top, behavior: 'instant' });

/** Primary operational Print Requests workspace combining live SSE queue, direct print, and lazy editor. */
export function OperatorOrdersWorkspace({ shopId }: { shopId: string }) {
  const vm = useOperatorOrders(shopId);
  const [editorState, setEditorState] = useState<{
    orderId: string;
    layout: SavedLayoutDetailDto | null;
  } | null>(null);
  const [preview, setPreview] = useState<{ orderId: string; file: OperatorOrderFileDto } | null>(
    null,
  );
  const savedScrollYRef = useRef(0);

  const activeOrder = vm.selectedOrder;
  const expired = activeOrder ? isOrderExpired(activeOrder.expiresAt, vm.nowMs) : false;
  const previewFile = activeOrder && preview?.orderId === activeOrder.id ? preview.file : null;
  const directPrint = useDirectOrderPrint(shopId, activeOrder, vm.selectedFileIds, expired);
  const isEditing = editorState !== null && activeOrder?.id === editorState.orderId;
  const showingMobileDetail = Boolean(vm.selectedOrderId);

  function handleSelectOrder(orderId: string) {
    setEditorState(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && !showingMobileDetail) {
      savedScrollYRef.current = window.scrollY;
      scrollWindowY();
    }
    void vm.selectOrder(orderId);
  }
  function handleBackToQueue() {
    setEditorState(null);
    vm.clearSelection();
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      requestAnimationFrame(() => scrollWindowY(savedScrollYRef.current));
    }
  }
  const openEditor = (layout?: SavedLayoutDetailDto) => {
    if (!activeOrder) return;
    scrollWindowY();
    setEditorState({ orderId: activeOrder.id, layout: layout ?? null });
  };
  const editFiles = activeOrder
    ? selectEditableOrderImages(activeOrder.files, vm.selectedFileIds)
    : [];

  return (
    <div className="flex flex-col gap-3">
      {vm.actionBanner && (
        <StatusBanner tone={vm.actionBanner.tone} message={vm.actionBanner.message} />
      )}

      {isEditing && activeOrder ? (
        <LazyPhotoEditorWorkspace
          key={`ed:${activeOrder.shopId}:${activeOrder.id}:${editorState.layout?.id ?? 'new'}`}
          shopId={shopId}
          order={activeOrder}
          initialFiles={editFiles}
          initialLayout={editorState.layout}
          nowMs={vm.nowMs}
          onSaved={() => undefined}
          onClose={() => setEditorState(null)}
        />
      ) : (
        <>
          <div className={showingMobileDetail ? 'hidden lg:block' : 'block'}>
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
            <div className={`lg:col-span-6 ${showingMobileDetail ? 'hidden lg:block' : 'block'}`}>
              <OrderQueueList
                items={vm.orders}
                pagination={vm.pagination}
                filter={vm.filter}
                selectedOrderId={vm.selectedOrderId}
                loading={vm.loadingList}
                error={vm.listError}
                nowMs={vm.nowMs}
                onSelectOrder={handleSelectOrder}
                onPageChange={vm.goToPage}
                onRetry={vm.refreshAll}
                onResetFilters={() => (vm.clearSearch(), vm.setStatusFilter('ALL'))}
              />
            </div>
            <div
              className={`lg:sticky lg:top-3 lg:col-span-6 ${showingMobileDetail ? 'block' : 'hidden lg:block'}`}
            >
              <OrderDetailPanel
                order={activeOrder}
                selectedFileIds={vm.selectedFileIds}
                loading={vm.loadingDetail}
                mutatingStatus={vm.mutatingStatus}
                error={vm.detailError}
                nowMs={vm.nowMs}
                downloadActor={vm.downloadActor}
                getFileStreamUrl={vm.getFileStreamUrl}
                getFileDownloadUrl={vm.getFileDownloadUrl}
                onBackToQueue={handleBackToQueue}
                onRetryDetail={() => vm.selectedOrderId && void vm.selectOrder(vm.selectedOrderId)}
                onOpenFile={(file) => activeOrder && setPreview({ orderId: activeOrder.id, file })}
                onToggleFile={vm.toggleFileSelection}
                onToggleAllFiles={vm.toggleAllEligibleFiles}
                onStatusTransition={(status) => void vm.updateStatus(status)}
                printing={directPrint.printing}
                printError={directPrint.printError}
                onOpenPrint={() => void directPrint.triggerPrintSelected()}
                onOpenEditor={(layout) => openEditor(layout)}
              />
            </div>
          </div>
          {activeOrder && (
            <ProtectedDocumentPreviewDialog
              shopId={activeOrder.shopId}
              orderId={activeOrder.id}
              file={previewFile}
              expired={expired}
              onClose={() => setPreview(null)}
            />
          )}
        </>
      )}
    </div>
  );
}
