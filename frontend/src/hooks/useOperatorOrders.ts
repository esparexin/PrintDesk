'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  OperatorOrderSseEvent,
  OperatorOrderSummaryDto,
  PaginationMeta,
} from '@printdesk/contracts';
import { listShopOrders } from '../lib/api/operatorOrders';
import { isRequestAbortedError } from '../lib/apiClient';
import * as opState from '../lib/operatorOrderState';
import { resolveAuthOrUiError } from '../lib/sessionStore';
import { useOperatorOrderDetail } from './useOperatorOrderDetail';
import { useOperatorOrderEvents } from './useOperatorOrderEvents';

/** Coordinates paginated shop print queue, live SSE stream, and active request details. */
export function useOperatorOrders(shopId: string) {
  const [filter, setFilter] = useState(opState.INITIAL_OPERATOR_FILTER);
  const [searchInput, setSearchInput] = useState('');
  const [orders, setOrders] = useState<OperatorOrderSummaryDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(opState.INITIAL_OPERATOR_PAGINATION);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeShopRef = useRef(shopId);
  const listAbortRef = useRef<AbortController | null>(null);
  const filterRef = useRef(filter);
  const ordersRef = useRef(orders);
  const totalRef = useRef(pagination.total);

  useEffect(() => {
    activeShopRef.current = shopId;
    filterRef.current = filter;
    ordersRef.current = orders;
    totalRef.current = pagination.total;
  }, [shopId, filter, orders, pagination.total]);

  const fetchQueue = useCallback(async (qFilter: opState.OperatorQueueFilterState) => {
    const targetShopId = activeShopRef.current;
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    setLoadingList(true);
    setListError(null);
    try {
      const res = await listShopOrders(targetShopId, opState.toOperatorListQuery(qFilter), {
        signal: controller.signal,
      });
      if (controller.signal.aborted || activeShopRef.current !== targetShopId) return;
      setOrders(res.items);
      setPagination(res.pagination);
      setNowMs(Date.now());
    } catch (err) {
      if (!isRequestAbortedError(err) && !controller.signal.aborted) {
        const msg = resolveAuthOrUiError(
          err,
          opState.toOperatorErrorMessage(err, 'Unable to load print requests.'),
        );
        if (msg) setListError(msg);
      }
    } finally {
      if (!controller.signal.aborted) setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => fetchQueue(opState.INITIAL_OPERATOR_FILTER));
    const timer = globalThis.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      listAbortRef.current?.abort();
      globalThis.clearInterval(timer);
    };
  }, [fetchQueue, shopId]);

  const onOrderUpdated = useCallback((updated: OperatorOrderSummaryDto) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  }, []);
  const detail = useOperatorOrderDetail(shopId, onOrderUpdated, setActionBanner);

  const handleSseEvent = useCallback(
    (event: OperatorOrderSseEvent) => {
      const next = opState.applySseEventToQueue(
        ordersRef.current,
        totalRef.current,
        filterRef.current,
        event,
      );
      setOrders(next.items);
      if (next.total !== totalRef.current) setPagination((p) => ({ ...p, total: next.total }));
      if (next.newOrderReceived && event.type === 'order.created') {
        setActionBanner({
          tone: 'info',
          message: `New print request received: ${event.order.orderNumber}`,
        });
      }
      detail.reconcileDetailEvent(event);
    },
    [detail],
  );

  const sseState = useOperatorOrderEvents({
    shopId,
    enabled: Boolean(shopId),
    onEvent: handleSseEvent,
    onReconnect: useCallback(() => void fetchQueue(filterRef.current), [fetchQueue]),
  });

  const applyFilter = useCallback(
    (patch: Partial<opState.OperatorQueueFilterState>) => {
      const next = { ...filterRef.current, ...patch };
      setFilter(next);
      void fetchQueue(next);
    },
    [fetchQueue],
  );

  return {
    filter,
    searchInput,
    setSearchInput,
    orders,
    pagination,
    ...detail,
    loadingList,
    listError,
    actionBanner,
    nowMs,
    sseState,
    submitSearch: () => applyFilter({ q: searchInput.trim(), page: 1 }),
    clearSearch: () => {
      setSearchInput('');
      applyFilter({ q: '', page: 1 });
    },
    setStatusFilter: (status: opState.OrderStatusFilterValue) => applyFilter({ status, page: 1 }),
    goToPage: (page: number) => applyFilter({ page }),
    refreshAll: () => {
      void fetchQueue(filterRef.current);
      if (detail.selectedOrderId) void detail.selectOrder(detail.selectedOrderId);
    },
  };
}
