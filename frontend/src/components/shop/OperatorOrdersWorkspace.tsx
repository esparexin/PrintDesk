'use client';

import { useRef, useState } from 'react';
import { useOperatorOrders } from '../../hooks/useOperatorOrders';
import { StatusBanner } from '../ui/StatusBanner';
import { OrderDetailPanel } from './OrderDetailPanel';
import { OrderQueueFilters } from './OrderQueueFilters';
import { OrderQueueList } from './OrderQueueList';
import { PrintWorkspacePanel } from './PrintWorkspacePanel';

export interface OperatorOrdersWorkspaceProps {
  shopId: string;
}

/**
 * Primary operational Print Requests workspace combining live SSE queue, mobile scroll memory, and printing.
 */
export function OperatorOrdersWorkspace({ shopId }: OperatorOrdersWorkspaceProps) {
  const vm = useOperatorOrders(shopId);
  const [printingOrderId, setPrintingOrderId] = useState<string | null>(null);
  const savedScrollYRef = useRef(0);

  const isPrintingActive =
    printingOrderId !== null &&
    vm.selectedOrder?.id === printingOrderId &&
    vm.selectedFileIds.length > 0;
  const showingMobileDetail = Boolean(vm.selectedOrderId);

  function handleSelectOrder(orderId: string) {
    setPrintingOrderId(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && !showingMobileDetail) {
      savedScrollYRef.current = window.scrollY;
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    void vm.selectOrder(orderId);
  }

  function handleBackToQueue() {
    setPrintingOrderId(null);
    vm.clearSelection();
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      const targetY = savedScrollYRef.current;
      requestAnimationFrame(() => window.scrollTo({ top: targetY, behavior: 'instant' }));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {vm.actionBanner && (
        <StatusBanner tone={vm.actionBanner.tone} message={vm.actionBanner.message} />
      )}

      {isPrintingActive && vm.selectedOrder ? (
        <PrintWorkspacePanel
          key={`${vm.selectedOrder.shopId}:${vm.selectedOrder.id}`}
          shopId={shopId}
          order={vm.selectedOrder}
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
                onResetFilters={() => {
                  vm.clearSearch();
                  vm.setStatusFilter('ALL');
                }}
              />
            </div>

            <div
              className={`lg:sticky lg:top-4 lg:col-span-5 ${showingMobileDetail ? 'block' : 'hidden lg:block'}`}
            >
              <OrderDetailPanel
                order={vm.selectedOrder}
                selectedFileIds={vm.selectedFileIds}
                loading={vm.loadingDetail}
                mutatingStatus={vm.mutatingStatus}
                error={vm.detailError}
                nowMs={vm.nowMs}
                getFileStreamUrl={vm.getFileStreamUrl}
                onBackToQueue={handleBackToQueue}
                onRetryDetail={() => {
                  if (vm.selectedOrderId) void vm.selectOrder(vm.selectedOrderId);
                }}
                onToggleFile={vm.toggleFileSelection}
                onToggleAllFiles={vm.toggleAllEligibleFiles}
                onStatusTransition={(status) => void vm.updateStatus(status)}
                onOpenPrint={() => {
                  if (vm.selectedOrder) {
                    if (typeof window !== 'undefined')
                      window.scrollTo({ top: 0, behavior: 'instant' });
                    setPrintingOrderId(vm.selectedOrder.id);
                  }
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
