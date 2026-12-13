'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type {
  OperatorOrderSseEvent,
  OperatorOrderSummaryDto,
  OrderStatus,
} from '@printdesk/contracts';
import * as api from '../lib/api/operatorOrders';
import { classifyApiErrorKind, isRequestAbortedError } from '../lib/apiClient';
import * as detailState from '../lib/operatorDetailState';
import * as opState from '../lib/operatorOrderState';
import * as sessionStore from '../lib/sessionStore';

/** Manages active order detail inspection with async race guards and cross-shop isolation. */
export function useOperatorOrderDetail(
  shopId: string,
  onOrderUpdated: (updated: OperatorOrderSummaryDto) => void,
  onBanner: (banner: { tone: 'success' | 'error' | 'info'; message: string } | null) => void,
) {
  const [state, setState] = useState(() => detailState.createInitialDetailState(shopId));
  const authSnapshot = useSyncExternalStore(
    sessionStore.subscribeAuthSession,
    sessionStore.getAuthSessionSnapshot,
    sessionStore.getAuthSessionSnapshot,
  );
  const shopRef = useRef(shopId);
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const mutatingRef = useRef(false);

  useEffect(() => {
    shopRef.current = shopId;
    seqRef.current += 1;
    mutatingRef.current = false;
    return () => abortRef.current?.abort();
  }, [shopId]);

  const isSameShop = state.shopId === shopId;
  const selectedOrderId = isSameShop ? state.orderId : null;
  const selectedOrder = isSameShop && state.order?.shopId === shopId ? state.order : null;

  const selectOrder = useCallback(
    async (orderId: string) => {
      const targetShop = shopRef.current;
      const seq = ++seqRef.current;
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setState((prev) => detailState.beginDetailSelection(prev, targetShop, orderId));
      onBanner(null);
      try {
        const res = await api.getShopOrderDetail(targetShop, orderId, { signal: ctrl.signal });
        if (ctrl.signal.aborted || seqRef.current !== seq || shopRef.current !== targetShop) return;
        if (res.id !== orderId || res.shopId !== targetShop) return;
        setState((prev) => detailState.resolveDetailLoadedState(prev, res));
      } catch (err) {
        if (!isRequestAbortedError(err) && !ctrl.signal.aborted && seqRef.current === seq) {
          const msg = sessionStore.resolveAuthOrUiError(
            err,
            opState.toOperatorErrorMessage(err, 'Unable to load request details.'),
          );
          setState((prev) => detailState.resolveDetailErrorState(prev, msg));
        }
      }
    },
    [onBanner],
  );

  const clearSelection = useCallback(() => {
    seqRef.current += 1;
    abortRef.current?.abort();
    setState(detailState.createInitialDetailState(shopRef.current));
  }, []);

  const updateStatus = useCallback(
    async (toStatus: OrderStatus) => {
      if (!selectedOrder || mutatingRef.current) return;
      const targetShop = shopRef.current;
      const targetOrderId = selectedOrder.id;
      const seq = seqRef.current;
      mutatingRef.current = true;
      setState((prev) => ({ ...prev, mutating: true }));
      onBanner(null);
      try {
        const updated = await api.updateShopOrderStatus(targetShop, targetOrderId, toStatus);
        if (shopRef.current !== targetShop || seqRef.current !== seq) return;
        setState((prev) => detailState.applyDetailUpdatedSummary(prev, updated));
        onOrderUpdated(updated);
        onBanner({ tone: 'success', message: `${updated.orderNumber} updated.` });
      } catch (err) {
        if (shopRef.current !== targetShop) return;
        if (classifyApiErrorKind(err) === 'conflict') void selectOrder(targetOrderId);
        const msg = sessionStore.resolveAuthOrUiError(
          err,
          opState.toOperatorErrorMessage(err, 'Unable to update status.'),
        );
        if (msg) onBanner({ tone: 'error', message: msg });
      } finally {
        mutatingRef.current = false;
        setState((prev) => ({ ...prev, mutating: false }));
      }
    },
    [onBanner, onOrderUpdated, selectOrder, selectedOrder],
  );

  const accessors = useMemo(
    () => detailState.createOrderFileAccessors(shopId, selectedOrder?.id, authSnapshot.session),
    [authSnapshot.session, selectedOrder?.id, shopId],
  );

  return {
    selectedOrderId,
    selectedOrder,
    selectedFileIds: isSameShop ? state.selectedFileIds : [],
    loadingDetail: isSameShop ? state.loading : false,
    mutatingStatus: isSameShop ? state.mutating : false,
    detailError: isSameShop ? state.error : null,
    selectOrder,
    clearSelection,
    toggleFileSelection: useCallback(
      (fid: string) =>
        setState((p) => ({
          ...p,
          selectedFileIds: opState.toggleSingleFileSelection(p.selectedFileIds, fid),
        })),
      [],
    ),
    toggleAllEligibleFiles: useCallback(() => {
      const next = opState.toggleAllCleanFileSelection(
        selectedOrder,
        state.selectedFileIds,
        Date.now(),
      );
      setState((p) => ({ ...p, selectedFileIds: next }));
    }, [selectedOrder, state.selectedFileIds]),
    updateStatus,
    reconcileDetailEvent: useCallback(
      (ev: OperatorOrderSseEvent) =>
        setState((p) => ({ ...p, order: opState.applySseEventToDetail(p.order, ev) })),
      [],
    ),
    ...accessors,
  };
}
