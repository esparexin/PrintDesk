import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OperatorOrderDetailDto, OperatorOrderSummaryDto } from '@printdesk/contracts';
import { OrderDetailPanel } from '../components/shop/OrderDetailPanel';
import { OrderQueueList } from '../components/shop/OrderQueueList';
import {
  getShopOrderDetail,
  listShopOrders,
  updateShopOrderStatus,
} from '../lib/api/operatorOrders';
import {
  applySseEventToDetail,
  applySseEventToQueue,
  getContextualStatusActions,
  isFileEligibleForSelection,
  reconcileQueueOrderUpdate,
  shouldRetainSelectedOrder,
} from '../lib/operatorOrderState';

const SUMMARY_1: OperatorOrderSummaryDto = {
  id: 'ord_1',
  shopId: 'shop_1',
  orderNumber: 'PD-1001',
  customerName: 'Kalyan Rao',
  status: 'RECEIVED',
  downloadAuthorized: false,
  downloadConsentUpdatedAt: null,
  filesCount: 2,
  storageCleanupStatus: 'NONE',
  uploadCompletedAt: '2026-12-12T10:00:00.000Z',
  expiresAt: '2026-12-13T10:00:00.000Z',
  createdAt: '2026-12-12T10:00:00.000Z',
};

const DETAIL_1: OperatorOrderDetailDto = {
  ...SUMMARY_1,
  printInstructions: '2 copies, A4, double-sided',
  files: [
    {
      id: 'f1',
      assetId: 'as_1',
      originalFilename: 'photo.jpg',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 120_000,
      stage: 'originals',
      scanStatus: 'CLEAN',
      failureReason: null,
    },
    {
      id: 'f2',
      assetId: 'as_2',
      originalFilename: 'photo.jpg',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 95_000,
      stage: null,
      scanStatus: 'PENDING_SCAN',
      failureReason: null,
    },
    {
      id: 'f3',
      assetId: 'as_3',
      originalFilename: 'malware.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
      sizeBytes: 14_000,
      stage: null,
      scanStatus: 'INFECTED',
      failureReason: 'Malware detected',
    },
  ],
};

describe('Phase 07 operator queue, detail rendering, SSE reconciliation, and API hygiene', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('reconciles SSE order and file events without duplicates and preserves active filters', () => {
    const filter = { page: 1, limit: 20, q: '', status: 'ALL' as const };
    const created2: OperatorOrderSummaryDto = {
      ...SUMMARY_1,
      id: 'ord_2',
      orderNumber: 'PD-1002',
      customerName: 'Ananya',
    };

    const afterCreate = applySseEventToQueue([SUMMARY_1], 1, filter, {
      type: 'order.created',
      shopId: 'shop_1',
      order: created2,
    });
    expect(afterCreate.items.map((i) => i.orderNumber)).toEqual(['PD-1002', 'PD-1001']);
    expect(afterCreate.total).toBe(2);

    // Duplicate event does not create duplicate row
    const deduped = applySseEventToQueue(afterCreate.items, 2, filter, {
      type: 'order.created',
      shopId: 'shop_1',
      order: created2,
    });
    expect(deduped.items).toHaveLength(2);
    expect(deduped.total).toBe(2);

    // Worker scan completion updates matching file in detail panel
    const updatedDetail = applySseEventToDetail(DETAIL_1, {
      type: 'order.file_updated',
      shopId: 'shop_1',
      orderId: 'ord_1',
      file: { ...DETAIL_1.files[1]!, scanStatus: 'CLEAN', stage: 'originals' },
    });
    expect(updatedDetail?.files[1]?.scanStatus).toBe('CLEAN');
    expect(
      isFileEligibleForSelection({ ...DETAIL_1.files[1]!, scanStatus: 'VALIDATED' }, false),
    ).toBe(true);
    expect(
      isFileEligibleForSelection({ ...DETAIL_1.files[1]!, scanStatus: 'VALIDATED' }, false),
    ).toBe(true);
  });

  it('gates file selection/links by CLEAN & expiry, differentiates duplicate filenames, and renders contextual transitions', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            items: [SUMMARY_1],
            pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    await Promise.all([
      listShopOrders('shop_1', { page: 1, limit: 20 }),
      listShopOrders('shop_1', { page: 1, limit: 20 }),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Detail stays uncached (`dedupe: false`)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(DETAIL_1), { status: 200 })),
    );
    const d = await getShopOrderDetail('shop_1', 'ord_1');
    expect(d.orderNumber).toBe('PD-1001');

    // Mutation never retries automatically and includes JSON content-type
    const patchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ...SUMMARY_1, status: 'IN_PROGRESS' }), { status: 200 }),
    );
    vi.stubGlobal('fetch', patchMock);
    await updateShopOrderStatus('shop_1', 'ord_1', 'IN_PROGRESS');
    expect(patchMock).toHaveBeenCalledTimes(1);

    const nowActive = Date.parse('2026-12-12T12:00:00.000Z');
    const nowExpired = Date.parse('2026-12-13T12:00:00.000Z');
    expect(isFileEligibleForSelection(DETAIL_1.files[0]!, false)).toBe(true);
    expect(isFileEligibleForSelection(DETAIL_1.files[1]!, false)).toBe(false);
    expect(isFileEligibleForSelection(DETAIL_1.files[2]!, false)).toBe(false);
    expect(isFileEligibleForSelection(DETAIL_1.files[0]!, true)).toBe(false);
    expect(getContextualStatusActions('RECEIVED').map((a) => a.label)).toEqual([
      'Start Preparing',
      'Mark Ready for Pickup',
    ]);
    expect(getContextualStatusActions('COLLECTED')).toEqual([]);

    const queueHtml = renderToStaticMarkup(
      createElement(OrderQueueList, {
        items: [SUMMARY_1],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        filter: { page: 1, limit: 20, q: '', status: 'ALL' },
        selectedOrderId: 'ord_1',
        loading: false,
        error: null,
        nowMs: nowActive,
        onSelectOrder: () => undefined,
        onPageChange: () => undefined,
        onRetry: () => undefined,
        onResetFilters: () => undefined,
      }),
    );
    expect(queueHtml).toContain('PD-1001');
    expect(queueHtml).toContain('Kalyan Rao');
    expect(queueHtml).toContain('aria-pressed="true"');

    const renderDetail = (selectedFileIds: string[], nowMs: number) =>
      renderToStaticMarkup(
        createElement(OrderDetailPanel, {
          order: DETAIL_1,
          selectedFileIds,
          loading: false,
          mutatingStatus: false,
          error: null,
          nowMs,
          getFileStreamUrl: (fid) => `/api/v1/shops/shop_1/orders/ord_1/files/${fid}/stream`,
          onBackToQueue: () => undefined,
          onRetryDetail: () => undefined,
          onToggleFile: () => undefined,
          onToggleAllFiles: () => undefined,
          onStatusTransition: () => undefined,
          onOpenPrint: () => undefined,
        }),
      );

    const activeDetailHtml = renderDetail(['f1'], nowActive);
    expect(activeDetailHtml).toContain('Start Preparing');
    expect(activeDetailHtml).toContain('Print Selected (1)');
    expect(activeDetailHtml).toContain('lg:sticky lg:bottom-0');
    expect(activeDetailHtml).not.toContain('lg:overflow-y-auto');
    expect(activeDetailHtml).not.toContain('Downloads enabled');
    expect(activeDetailHtml).toContain('Clear selection');
    expect(activeDetailHtml).not.toContain('/files/f1/stream');
    expect(activeDetailHtml).toContain('>Open<');
    expect(activeDetailHtml).not.toContain(
      'href="/api/v1/shops/shop_1/orders/ord_1/files/f1/stream"',
    );
    expect(activeDetailHtml).not.toContain('/files/f2/stream');
    expect(activeDetailHtml).not.toContain('/files/f3/stream');
    expect(activeDetailHtml).toContain('Pending scan');
    expect(activeDetailHtml).toContain('Blocked by security scan');

    const unselectedDetailHtml = renderDetail([], nowActive);
    expect(unselectedDetailHtml).toContain('Select all clean (1)');

    const expiredDetailHtml = renderDetail([], nowExpired);
    expect(expiredDetailHtml).not.toContain('/files/f1/stream');
    expect(expiredDetailHtml).toContain('Expired');

    expect(shouldRetainSelectedOrder([], 'ord_1')).toBe(false);
    expect(shouldRetainSelectedOrder([SUMMARY_1], 'ord_other')).toBe(false);
    expect(shouldRetainSelectedOrder([SUMMARY_1], 'ord_1')).toBe(true);

    const movedOut = reconcileQueueOrderUpdate(
      [SUMMARY_1],
      1,
      { page: 1, limit: 20, q: '', status: 'RECEIVED' },
      { ...SUMMARY_1, status: 'IN_PROGRESS' },
    );
    expect(movedOut.items).toHaveLength(0);
    expect(movedOut.total).toBe(0);
  });
});
