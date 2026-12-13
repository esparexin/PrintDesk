'use client';

import { useRef, useState } from 'react';
import type { SavedLayoutDetailDto } from '@printdesk/contracts';
import { useOperatorOrders } from '../../hooks/useOperatorOrders';
import { selectEditableOrderImages } from '../../lib/orderFormatting';
import { LazyPhotoEditorWorkspace } from '../editor/LazyPhotoEditor';
import { StatusBanner } from '../ui/StatusBanner';
import { OrderDetailPanel } from './OrderDetailPanel';
import { OrderQueueFilters } from './OrderQueueFilters';
import { OrderQueueList } from './OrderQueueList';
import { PrintWorkspacePanel } from './PrintWorkspacePanel';

const scrollWindowY = (top = 0) =>
  typeof window !== 'undefined' && window.scrollTo({ top, behavior: 'instant' });

/** Primary operational Print Requests workspace combining live SSE queue, printing, and lazy editor. */
export function OperatorOrdersWorkspace({ shopId }: { shopId: string }) {
  const vm = useOperatorOrders(shopId);
  const [printingOrderId, setPrintingOrderId] = useState<string | null>(null);
  const [editorState, setEditorState] = useState<{
    orderId: string;
    layout: SavedLayoutDetailDto | null;
  } | null>(null);
  const savedScrollYRef = useRef(0);

  const activeOrder = vm.selectedOrder;
  const isEditing = editorState !== null && activeOrder?.id === editorState.orderId;
  const isPrinting =
    !isEditing &&
    printingOrderId !== null &&
    activeOrder?.id === printingOrderId &&
    vm.selectedFileIds.length > 0;
  const showingMobileDetail = Boolean(vm.selectedOrderId);

  function handleSelectOrder(orderId: string) {
    setPrintingOrderId(null);
    setEditorState(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && !showingMobileDetail) {
      savedScrollYRef.current = window.scrollY;
      scrollWindowY();
    }
    void vm.selectOrder(orderId);
  }
  function handleBackToQueue() {
    setPrintingOrderId(null);
    setEditorState(null);
    vm.clearSelection();
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      requestAnimationFrame(() => scrollWindowY(savedScrollYRef.current));
    }
  }
  const openWorkspace = (mode: 'print' | 'edit', layout?: SavedLayoutDetailDto) => {
    if (!activeOrder) return;
    scrollWindowY();
    if (mode === 'print') setPrintingOrderId(activeOrder.id);
    else setEditorState({ orderId: activeOrder.id, layout: layout ?? null });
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
      ) : isPrinting && activeOrder ? (
        <PrintWorkspacePanel
          key={`${activeOrder.shopId}:${activeOrder.id}`}
          shopId={shopId}
          order={activeOrder}
          selectedFileIds={vm.selectedFileIds}
          nowMs={vm.nowMs}
          mutatingStatus={vm.mutatingStatus}
          onClose={() => setPrintingOrderId(null)}
          onStatusTransition={(status) => void vm.updateStatus(status)}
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
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5">
            <div className={`lg:col-span-7 ${showingMobileDetail ? 'hidden lg:block' : 'block'}`}>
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
              className={`lg:sticky lg:top-4 lg:col-span-5 ${showingMobileDetail ? 'block' : 'hidden lg:block'}`}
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
                onToggleFile={vm.toggleFileSelection}
                onToggleAllFiles={vm.toggleAllEligibleFiles}
                onStatusTransition={(status) => void vm.updateStatus(status)}
                onOpenPrint={() => openWorkspace('print')}
                onOpenEditor={(layout) => openWorkspace('edit', layout)}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
