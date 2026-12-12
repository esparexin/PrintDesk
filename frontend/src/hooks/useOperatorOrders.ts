'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { OperatorOrderSseEvent, OperatorOrderSummaryDto } from '@printdesk/contracts';
import * as dState from '../lib/operatorDetailState';
import * as opState from '../lib/operatorOrderState';
import { useOperatorOrderDetail } from './useOperatorOrderDetail';
import { useOperatorOrderEvents } from './useOperatorOrderEvents';

/** Coordinates paginated shop print queue, live SSE stream, and active request details. */
export function useOperatorOrders(shopId: string) {
  const [filter, setFilter] = useState(opState.INITIAL_OPERATOR_FILTER);
  const [searchInput, setSearchInputState] = useState('');
  const [actionBanner, setActionBanner] = useState<dState.OperatorBanner | null>(null);
  const [queue, setQueue] = useState(() =>
    dState.createInitialQueueSlice(opState.INITIAL_OPERATOR_PAGINATION),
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
    if (typeof total === 'number') setQueue((p) => dState.patchQueueSlice(p, items, total));
    dState.clearStaleOrderSelection(refs.current.detail, items);
  }, []);

  const onOrderUpdated = useCallback(
    (updated: OperatorOrderSummaryDto) => {
      const next = dState.resolveOrderStatusOutcome(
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
      const outcome = await dState.fetchOperatorQueueResult(targetShop, qFilter, ctrl.signal);
      if (
        ctrl.signal.aborted ||
        r.seq !== seq ||
        r.shopId !== targetShop ||
        outcome.kind === 'aborted'
      )
        return;
      if (outcome.kind === 'error') {
        setQueue((p) => dState.resolveQueueErrorSlice(p, outcome.message));
        return;
      }
      setQueue(dState.resolveQueueLoadedSlice(outcome.data));
      syncQueueState(outcome.data.items);
    },
    [syncQueueState],
  );

  useEffect(() => {
    const r = refs.current;
    void Promise.resolve().then(() => fetchQueue(opState.INITIAL_OPERATOR_FILTER));
    const timer = globalThis.setInterval(
      () => setQueue((p) => ({ ...p, nowMs: Date.now() })),
      30_000,
    );
    return () => {
      r.seq += 1;
      r.abort?.abort();
      globalThis.clearInterval(timer);
    };
  }, [fetchQueue, shopId]);

  const handleSseEvent = useCallback(
    (ev: OperatorOrderSseEvent) => {
      if (ev.shopId !== refs.current.shopId) return;
      const out = dState.resolveSseQueueOutcome(refs.current.queue, refs.current.filter, ev);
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
    enabled: Boolean(shopId),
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
    clearSearch: () => {
      setSearchInput('');
      applyFilter({ q: '', page: 1 });
    },
    setStatusFilter: (status: opState.OrderStatusFilterValue) => applyFilter({ status, page: 1 }),
    goToPage: (page: number) => applyFilter({ page }),
  };
}
