import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OperatorOrderSummaryDto } from '@printdesk/contracts';
import { OrderQueueFilters } from '../components/shop/OrderQueueFilters';
import { OrderQueueList } from '../components/shop/OrderQueueList';
import { listShopOrders } from '../lib/api/operatorOrders';
import {
  applySseEventToQueue,
  INITIAL_OPERATOR_FILTER,
  OPERATOR_STATUS_FILTERS,
  toOperatorListQuery,
} from '../lib/operatorOrderState';

const noop = () => undefined;
const NOW_MS = Date.parse('2026-12-14T12:00:00.000Z');

const ACTIVE_RECEIVED: OperatorOrderSummaryDto = {
  id: 'ord_1',
  shopId: 'shop_1',
  orderNumber: 'PD-1001',
  customerName: 'Asha',
  status: 'RECEIVED',
  downloadAuthorized: false,
  downloadConsentUpdatedAt: null,
  filesCount: 1,
  storageCleanupStatus: 'NONE',
  uploadCompletedAt: '2026-12-14T10:00:00.000Z',
  expiresAt: '2026-12-15T10:00:00.000Z',
  createdAt: '2026-12-14T10:00:00.000Z',
};

const EXPIRED_RECEIVED: OperatorOrderSummaryDto = {
  ...ACTIVE_RECEIVED,
  id: 'ord_2',
  orderNumber: 'PD-1002',
  customerName: 'Ravi',
  expiresAt: '2026-12-14T11:00:00.000Z',
};

describe('Phase 05 Print Requests default RECEIVED and dedicated EXPIRED filters', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('defaults initial filter to RECEIVED, includes EXPIRED filter tab, and formats API queries', async () => {
    expect(INITIAL_OPERATOR_FILTER.status).toBe('RECEIVED');
    expect(OPERATOR_STATUS_FILTERS.map((item) => item.value)).toEqual([
      'RECEIVED',
      'IN_PROGRESS',
      'READY_FOR_PICKUP',
      'COLLECTED',
      'EXPIRED',
      'ALL',
    ]);

    expect(toOperatorListQuery(INITIAL_OPERATOR_FILTER)).toEqual({
      page: 1,
      limit: 20,
      status: 'RECEIVED',
      expired: 'exclude',
    });
    expect(toOperatorListQuery({ ...INITIAL_OPERATOR_FILTER, status: 'EXPIRED' })).toEqual({
      page: 1,
      limit: 20,
      expired: 'only',
    });

    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            items: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    await listShopOrders(
      'shop_1',
      toOperatorListQuery({ ...INITIAL_OPERATOR_FILTER, status: 'EXPIRED' }),
    );
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('expired=only');

    const filtersHtml = renderToStaticMarkup(
      createElement(OrderQueueFilters, {
        searchInput: '',
        activeQuery: '',
        activeStatus: 'RECEIVED',
        sseState: 'live',
        loading: false,
        onSearchInputChange: noop,
        onSearchSubmit: noop,
        onClearSearch: noop,
        onStatusChange: noop,
        onRefresh: noop,
      }),
    );
    expect(filtersHtml).toContain('>Received<');
    expect(filtersHtml).toContain('>Expired<');

    const emptyExpiredHtml = renderToStaticMarkup(
      createElement(OrderQueueList, {
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        filter: { page: 1, limit: 20, q: '', status: 'EXPIRED' },
        selectedOrderId: null,
        loading: false,
        error: null,
        nowMs: NOW_MS,
        onSelectOrder: noop,
        onPageChange: noop,
        onRetry: noop,
        onResetFilters: noop,
      }),
    );
    expect(emptyExpiredHtml).toContain('No expired print requests');
  });

  it('excludes expired orders from active RECEIVED SSE reconciliation and routes them to EXPIRED', () => {
    const expiredIgnored = applySseEventToQueue(
      [ACTIVE_RECEIVED],
      1,
      INITIAL_OPERATOR_FILTER,
      { type: 'order.created', shopId: 'shop_1', order: EXPIRED_RECEIVED },
      NOW_MS,
    );
    expect(expiredIgnored.items.map((o) => o.orderNumber)).toEqual(['PD-1001']);
    expect(expiredIgnored.newOrderReceived).toBe(false);

    const expiredMatched = applySseEventToQueue(
      [],
      0,
      { ...INITIAL_OPERATOR_FILTER, status: 'EXPIRED' },
      { type: 'order.created', shopId: 'shop_1', order: EXPIRED_RECEIVED },
      NOW_MS,
    );
    expect(expiredMatched.items.map((o) => o.orderNumber)).toEqual(['PD-1002']);
    expect(expiredMatched.newOrderReceived).toBe(true);
  });
});
