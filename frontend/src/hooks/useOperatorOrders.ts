'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { OperatorOrderSseEvent, OperatorOrderSummaryDto } from '@printdesk/contracts';
import * as dState from '../lib/operatorDetailState';
import * as opState from '../lib/operatorOrderState';
import * as qState from '../lib/operatorQueueSlice';
import { useOperatorOrderDetail } from './useOperatorOrderDetail';
import { useOperatorOrderEvents } from './useOperatorOrderEvents';

/** Coordinates paginated shop print queue, live SSE stream, and active request details. */
export function useOperatorOrders(shopId: string, isActiveTab = true, enabled = true) {
  const [filter, setFilter] = useState(opState.INITIAL_OPERATOR_FILTER);
  const [searchInput, setSearchInputState] = useState('');
  const [actionBanner, setActionBanner] = useState<qState.OperatorBanner | null>(null);
  const [queue, setQueue] = useState(() =>
    qState.createInitialQueueSlice(opState.INITIAL_OPERATOR_PAGINATION),
  );
  const refs = useRef({
    shopId,
    seq: 0,
    abort: null as AbortController | null,
    filter,
    search: '',
    queue,
    detail: null as ReturnType<typeof useOperatorOrderDetail> | null,
  });

  const syncQueueState = useCallback((items: OperatorOrderSummaryDto[], total?: number) => {
    if (typeof total === 'number') setQueue((p) => qState.patchQueueSlice(p, items, total));
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    dState.syncDetailSelectionWithQueue(refs.current.detail, items, isDesktop);
  }, []);

  const onOrderUpdated = useCallback(
    (updated: OperatorOrderSummaryDto) => {
      const next = qState.resolveOrderStatusOutcome(
        refs.current.queue,
        refs.current.filter,
        updated,
      );
      syncQueueState(next.items, next.total);
    },
    [syncQueueState],
  );

  const detail = useOperatorOrderDetail(shopId, onOrderUpdated, setActionBanner);
  useEffect(() => {
    Object.assign(refs.current, { shopId, filter, queue, detail });
  }, [shopId, filter, queue, detail]);

  const fetchQueue = useCallback(
    async (qFilter: opState.OperatorQueueFilterState) => {
      const r = refs.current;
      const targetShop = r.shopId;
      const seq = ++r.seq;
      r.abort?.abort();
      const ctrl = new AbortController();
      r.abort = ctrl;
      setQueue((p) => ({ ...p, loadingList: true, listError: null }));
      const outcome = await qState.fetchOperatorQueueResult(targetShop, qFilter, ctrl.signal);
      const invalid =
        ctrl.signal.aborted ||
        r.seq !== seq ||
        r.shopId !== targetShop ||
        outcome.kind === 'aborted';
      if (invalid) return;
      if (outcome.kind === 'error') {
        setQueue((p) => qState.resolveQueueErrorSlice(p, outcome.message));
        return;
      }
      setQueue(qState.resolveQueueLoadedSlice(outcome.data));
      syncQueueState(outcome.data.items);
    },
    [syncQueueState],
  );

  useEffect(() => {
    if (!enabled) return undefined;
    const r = refs.current;
    void Promise.resolve().then(() => fetchQueue(opState.INITIAL_OPERATOR_FILTER));
    return () => {
      r.seq += 1;
      r.abort?.abort();
    };
  }, [enabled, fetchQueue, shopId]);

  useEffect(() => {
    if (!enabled || !isActiveTab) return undefined;
    const t = globalThis.setInterval(() => setQueue((p) => ({ ...p, nowMs: Date.now() })), 30_000);
    return () => globalThis.clearInterval(t);
  }, [enabled, isActiveTab]);

  const handleSseEvent = useCallback(
    (ev: OperatorOrderSseEvent) => {
      if (ev.shopId !== refs.current.shopId) return;
      const out = qState.resolveSseQueueOutcome(refs.current.queue, refs.current.filter, ev);
      if (out.banner) setActionBanner(out.banner);
      detail.reconcileDetailEvent(ev);
      syncQueueState(out.items, out.total);
    },
    [detail, syncQueueState],
  );

  const refreshAll = useCallback(() => {
    void fetchQueue(refs.current.filter);
    const id = refs.current.detail?.selectedOrderId;
    if (id) void refs.current.detail?.selectOrder(id);
  }, [fetchQueue]);

  const sseState = useOperatorOrderEvents({
    shopId,
    enabled: Boolean(shopId && enabled),
    active: isActiveTab,
    onEvent: handleSseEvent,
    onReconnect: refreshAll,
  });

  const applyFilter = useCallback(
    (patch: Partial<opState.OperatorQueueFilterState>) => {
      const next = { ...refs.current.filter, ...patch };
      refs.current.filter = next;
      setFilter(next);
      void fetchQueue(next);
    },
    [fetchQueue],
  );

  const setSearchInput = useCallback((v: string) => {
    refs.current.search = v;
    setSearchInputState(v);
  }, []);

  return {
    filter,
    searchInput,
    actionBanner,
    sseState,
    ...detail,
    ...queue,
    refreshAll,
    setSearchInput,
    submitSearch: () => applyFilter({ q: refs.current.search.trim(), page: 1 }),
    clearSearch: () => (setSearchInput(''), applyFilter({ q: '', page: 1 })),
    resetFilters: () => (setSearchInput(''), applyFilter(opState.INITIAL_OPERATOR_FILTER)),
    setStatusFilter: (status: opState.OrderStatusFilterValue) => applyFilter({ status, page: 1 }),
    goToPage: (page: number) => applyFilter({ page }),
  };
}
