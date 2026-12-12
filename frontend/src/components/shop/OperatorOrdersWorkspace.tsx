'use client';

import { useOperatorOrders } from '../../hooks/useOperatorOrders';
import { StatusBanner } from '../ui/StatusBanner';
import { OrderDetailPanel } from './OrderDetailPanel';
import { OrderQueueFilters } from './OrderQueueFilters';
import { OrderQueueList } from './OrderQueueList';

export interface OperatorOrdersWorkspaceProps {
  shopId: string;
}

/**
 * Primary operational Print Requests workspace combining live SSE queue and request inspection.
 */
export function OperatorOrdersWorkspace({ shopId }: OperatorOrdersWorkspaceProps) {
  const vm = useOperatorOrders(shopId);
  const showingMobileDetail = Boolean(vm.selectedOrderId);

  return (
    <div className="flex flex-col gap-4">
      {vm.actionBanner && (
        <StatusBanner tone={vm.actionBanner.tone} message={vm.actionBanner.message} />
      )}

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
        <div className={`lg:col-span-7 ${showingMobileDetail ? 'hidden lg:block' : 'block'}`}>
          <OrderQueueList
            items={vm.orders}
            pagination={vm.pagination}
            filter={vm.filter}
            selectedOrderId={vm.selectedOrderId}
            loading={vm.loadingList}
            error={vm.listError}
            nowMs={vm.nowMs}
            onSelectOrder={(id) => void vm.selectOrder(id)}
            onPageChange={vm.goToPage}
            onRetry={vm.refreshAll}
            onResetFilters={() => {
              vm.clearSearch();
              vm.setStatusFilter('ALL');
            }}
          />
        </div>

        <div className={`lg:col-span-5 ${showingMobileDetail ? 'block' : 'hidden lg:block'}`}>
          <OrderDetailPanel
            order={vm.selectedOrder}
            selectedFileIds={vm.selectedFileIds}
            loading={vm.loadingDetail}
            mutatingStatus={vm.mutatingStatus}
            error={vm.detailError}
            nowMs={vm.nowMs}
            getFileStreamUrl={vm.getFileStreamUrl}
            onBackToQueue={vm.clearSelection}
            onRetryDetail={() => {
              if (vm.selectedOrderId) void vm.selectOrder(vm.selectedOrderId);
            }}
            onToggleFile={vm.toggleFileSelection}
            onToggleAllFiles={vm.toggleAllEligibleFiles}
            onStatusTransition={(status) => void vm.updateStatus(status)}
          />
        </div>
      </div>
    </div>
  );
}
