import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { OperatorOrderDetailDto, OperatorOrderSummaryDto } from '@printdesk/contracts';
import { OrderDetailPanel } from '../components/shop/OrderDetailPanel';
import { OrderQueueFilters } from '../components/shop/OrderQueueFilters';
import { OrderQueueList } from '../components/shop/OrderQueueList';
import { ShopSwitcher } from '../components/shop/ShopSwitcher';
import {
  applyDetailUpdatedSummary,
  createInitialDetailState,
  reconcileDetailSseUpdate,
  resolveDetailLoadedState,
  syncDetailSelectionWithQueue,
} from '../lib/operatorDetailState';

const noop = () => undefined;
const NOW_ACTIVE = Date.parse('2026-12-12T12:00:00.000Z');
const NOW_EXPIRED = Date.parse('2026-12-13T12:00:00.000Z');

const SUMMARY_1: OperatorOrderSummaryDto = {
  id: 'ord_1',
  shopId: 'shop_1',
  orderNumber: 'PD-1001',
  customerName: 'Kalyan Rao',
  status: 'RECEIVED',
  downloadAuthorized: true,
  downloadConsentUpdatedAt: '2026-12-12T10:01:00.000Z',
  filesCount: 3,
  storageCleanupStatus: 'NONE',
  uploadCompletedAt: '2026-12-12T10:00:00.000Z',
  expiresAt: '2026-12-13T10:00:00.000Z',
  createdAt: '2026-12-12T10:00:00.000Z',
};

const SUMMARY_2: OperatorOrderSummaryDto = {
  ...SUMMARY_1,
  id: 'ord_2',
  orderNumber: 'PD-1002',
  customerName: 'Ananya',
  status: 'IN_PROGRESS',
};

const makeFile = (
  id: string,
  name: string,
  ext: 'pdf' | 'jpg' | 'png',
  mime: 'application/pdf' | 'image/jpeg' | 'image/png',
  scanStatus: 'CLEAN' | 'VALIDATED' | 'PENDING_SCAN',
) => ({
  id,
  assetId: `as_${id}`,
  originalFilename: name,
  extension: ext,
  mimeType: mime,
  sizeBytes: 90_000,
  stage: scanStatus === 'PENDING_SCAN' ? null : ('originals' as const),
  scanStatus,
  failureReason: null,
});

const DETAIL_1: OperatorOrderDetailDto = {
  ...SUMMARY_1,
  printInstructions: '2 copies, A4, double-sided',
  files: [
    makeFile('f_clean', 'document.pdf', 'pdf', 'application/pdf', 'CLEAN'),
    makeFile('f_val', 'passport.jpg', 'jpg', 'image/jpeg', 'VALIDATED'),
    makeFile('f_pending', 'scan.png', 'png', 'image/png', 'PENDING_SCAN'),
  ],
};

describe('PR 3 operator dashboard selection, SSE sync, and UI rendering', () => {
  it('auto-selects eligible files on open and preserves valid selections across live SSE updates', () => {
    const base = createInitialDetailState('shop_1');
    const loaded = resolveDetailLoadedState(base, DETAIL_1, NOW_ACTIVE);
    expect(loaded.selectedFileIds).toEqual(['f_clean', 'f_val']);

    const customSelected = { ...loaded, selectedFileIds: ['f_val'] };
    const refreshed = resolveDetailLoadedState(customSelected, DETAIL_1, NOW_ACTIVE);
    expect(refreshed.selectedFileIds).toEqual(['f_val']);

    const fileScanned = reconcileDetailSseUpdate(
      customSelected,
      {
        type: 'order.file_updated',
        shopId: 'shop_1',
        orderId: 'ord_1',
        file: { ...DETAIL_1.files[2]!, scanStatus: 'VALIDATED', stage: 'originals' },
      },
      NOW_ACTIVE,
    );
    expect(fileScanned.selectedFileIds).toEqual(['f_val']);

    const fileFailed = reconcileDetailSseUpdate(
      customSelected,
      {
        type: 'order.file_updated',
        shopId: 'shop_1',
        orderId: 'ord_1',
        file: { ...DETAIL_1.files[1]!, scanStatus: 'FAILED', stage: null },
      },
      NOW_ACTIVE,
    );
    expect(fileFailed.selectedFileIds).toEqual([]);

    const expiredUpdate = applyDetailUpdatedSummary(loaded, SUMMARY_1, NOW_EXPIRED);
    expect(expiredUpdate.selectedFileIds).toEqual([]);
  });

  it('auto-selects first queue order on desktop only, preserves valid selection, and clears stale details', () => {
    const selectOrder = vi.fn(async () => undefined);
    const clearSelection = vi.fn();
    const sync = (
      selectedOrderId: string | null,
      items: OperatorOrderSummaryDto[],
      desktop: boolean,
    ) =>
      syncDetailSelectionWithQueue(
        { selectedOrderId, selectOrder, clearSelection },
        items,
        desktop,
      );

    sync(null, [SUMMARY_1, SUMMARY_2], false);
    expect(selectOrder).not.toHaveBeenCalled();

    sync(null, [SUMMARY_1, SUMMARY_2], true);
    expect(selectOrder).toHaveBeenCalledWith('ord_1');

    selectOrder.mockClear();
    sync('ord_2', [SUMMARY_1, SUMMARY_2], true);
    expect(selectOrder).not.toHaveBeenCalled();
    expect(clearSelection).not.toHaveBeenCalled();

    sync('ord_2', [SUMMARY_1], false);
    expect(clearSelection).toHaveBeenCalledTimes(1);

    clearSelection.mockClear();
    sync('ord_2', [], true);
    expect(clearSelection).toHaveBeenCalledTimes(1);
  });

  it('renders compact workspace header, filters, populated/empty queue, and detail panel', () => {
    const mkShop = (
      shopId: string,
      shopName: string,
      shopSlug: string,
      role: 'OWNER' | 'OPERATOR',
    ) => ({
      shopId,
      shopName,
      shopSlug,
      shopActive: true,
      role,
    });
    const switcherHtml = renderToStaticMarkup(
      createElement(ShopSwitcher, {
        memberships: [
          mkShop('shop_1', 'Sunrise Print', 'sunrise', 'OWNER'),
          mkShop('shop_2', 'Branch Two', 'branch-two', 'OPERATOR'),
        ],
        activeShopId: 'shop_1',
        detail: null,
        activeTab: 'orders',
        onSelectShop: noop,
        onSelectTab: noop,
      }),
    );
    expect(switcherHtml).toContain('Sunrise Print (OWNER)');
    expect(switcherHtml).not.toContain('/s/sunrise · OWNER');

    const filtersHtml = renderToStaticMarkup(
      createElement(OrderQueueFilters, {
        onRefresh: noop,
        onStatusChange: noop,
        onClearSearch: noop,
        onSearchSubmit: noop,
        onSearchInputChange: noop,
        loading: true,
        sseState: 'offline',
        activeStatus: 'RECEIVED',
        activeQuery: '',
        searchInput: 'PD-1001',
      }),
    );
    expect(filtersHtml).toContain('Offline');
    expect(filtersHtml).toContain('Syncing…');

    const queueBase = {
      selectedOrderId: 'ord_1' as string | null,
      loading: false,
      error: null,
      nowMs: NOW_ACTIVE,
      onSelectOrder: noop,
      onPageChange: noop,
      onRetry: noop,
      onResetFilters: noop,
      pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
      filter: { page: 1, limit: 20, q: '', status: 'ALL' as const },
    };
    const queueHtml = renderToStaticMarkup(
      createElement(OrderQueueList, { ...queueBase, items: [SUMMARY_1, SUMMARY_2] }),
    );
    expect(queueHtml).toContain('PD-1001');
    expect(queueHtml).toContain('PD-1002');

    const emptyHtml = renderToStaticMarkup(
      createElement(OrderQueueList, {
        ...queueBase,
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        filter: { page: 1, limit: 20, q: 'missing', status: 'ALL' },
        selectedOrderId: null,
      }),
    );
    expect(emptyHtml).toContain('No matching print requests');
    expect(emptyHtml).toContain('Clear filters');

    const detailHtml = renderToStaticMarkup(
      createElement(OrderDetailPanel, {
        order: DETAIL_1,
        selectedFileIds: ['f_clean', 'f_val'],
        loading: false,
        mutatingStatus: false,
        error: null,
        nowMs: NOW_ACTIVE,
        getFileStreamUrl: (id) => `/stream/${id}`,
        onBackToQueue: noop,
        onRetryDetail: noop,
        onToggleFile: noop,
        onToggleAllFiles: noop,
        onStatusTransition: noop,
        onOpenPrint: noop,
        onOpenEditor: noop,
      }),
    );
    expect(detailHtml).toContain('Print Selected (2)');
    expect(detailHtml).toContain('Edit Selected (1)');
    expect(detailHtml).toContain('Downloads enabled');
    expect(detailHtml).toContain('2 copies, A4, double-sided');
  });
});
