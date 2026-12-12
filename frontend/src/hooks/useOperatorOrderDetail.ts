'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  OperatorOrderDetailDto,
  OperatorOrderSseEvent,
  OperatorOrderSummaryDto,
  OrderStatus,
} from '@printdesk/contracts';
import {
  buildOperatorOrderFileStreamUrl,
  getShopOrderDetail,
  updateShopOrderStatus,
} from '../lib/api/operatorOrders';
import { classifyApiErrorKind, isRequestAbortedError } from '../lib/apiClient';
import {
  applySseEventToDetail,
  toOperatorErrorMessage,
  toggleAllCleanFileSelection,
  toggleSingleFileSelection,
} from '../lib/operatorOrderState';
import { resolveAuthOrUiError } from '../lib/sessionStore';

/**
 * Manages active order detail inspection, clean-file multi-selection, and status transition updates.
 */
export function useOperatorOrderDetail(
  shopId: string,
  onOrderUpdated: (updated: OperatorOrderSummaryDto) => void,
  onBanner: (banner: { tone: 'success' | 'error' | 'info'; message: string } | null) => void,
) {
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<OperatorOrderDetailDto | null>(null);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [mutatingStatus, setMutatingStatus] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const activeShopRef = useRef(shopId);
  const abortRef = useRef<AbortController | null>(null);
  const mutatingRef = useRef(false);

  useEffect(() => {
    activeShopRef.current = shopId;
    return () => abortRef.current?.abort();
  }, [shopId]);

  const selectOrder = useCallback(
    async (orderId: string) => {
      const targetShopId = activeShopRef.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setSelectedOrderId(orderId);
      setSelectedFileIds([]);
      setDetailError(null);
      onBanner(null);
      setLoadingDetail(true);
      try {
        const detail = await getShopOrderDetail(targetShopId, orderId, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted && activeShopRef.current === targetShopId) {
          setSelectedOrder(detail);
        }
      } catch (err) {
        if (!isRequestAbortedError(err) && !controller.signal.aborted) {
          const msg = resolveAuthOrUiError(
            err,
            toOperatorErrorMessage(err, 'Unable to load request details.'),
          );
          if (msg) setDetailError(msg);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingDetail(false);
      }
    },
    [onBanner],
  );

  const clearSelection = useCallback(() => {
    abortRef.current?.abort();
    setSelectedOrderId(null);
    setSelectedOrder(null);
    setSelectedFileIds([]);
    setDetailError(null);
  }, []);

  const toggleFileSelection = useCallback((fileId: string) => {
    setSelectedFileIds((prev) => toggleSingleFileSelection(prev, fileId));
  }, []);

  const toggleAllEligibleFiles = useCallback(() => {
    setSelectedFileIds((prev) => toggleAllCleanFileSelection(selectedOrder, prev, Date.now()));
  }, [selectedOrder]);

  const updateStatus = useCallback(
    async (toStatus: OrderStatus) => {
      if (!selectedOrder || mutatingRef.current) return;
      const targetShopId = activeShopRef.current;
      mutatingRef.current = true;
      setMutatingStatus(true);
      onBanner(null);
      try {
        const updated = await updateShopOrderStatus(targetShopId, selectedOrder.id, toStatus);
        setSelectedOrder((prev) =>
          prev && prev.id === updated.id ? { ...prev, ...updated } : prev,
        );
        onOrderUpdated(updated);
        onBanner({ tone: 'success', message: `${updated.orderNumber} updated.` });
      } catch (err) {
        if (classifyApiErrorKind(err) === 'conflict') void selectOrder(selectedOrder.id);
        const msg = resolveAuthOrUiError(
          err,
          toOperatorErrorMessage(err, 'Unable to update status.'),
        );
        if (msg) onBanner({ tone: 'error', message: msg });
      } finally {
        mutatingRef.current = false;
        setMutatingStatus(false);
      }
    },
    [onBanner, onOrderUpdated, selectOrder, selectedOrder],
  );

  const reconcileDetailEvent = useCallback((event: OperatorOrderSseEvent) => {
    setSelectedOrder((prev) => applySseEventToDetail(prev, event));
  }, []);

  return {
    selectedOrderId,
    selectedOrder,
    selectedFileIds,
    loadingDetail,
    mutatingStatus,
    detailError,
    selectOrder,
    clearSelection,
    toggleFileSelection,
    toggleAllEligibleFiles,
    updateStatus,
    reconcileDetailEvent,
    getFileStreamUrl: useCallback(
      (fileId: string) =>
        selectedOrder ? buildOperatorOrderFileStreamUrl(shopId, selectedOrder.id, fileId) : '',
      [selectedOrder, shopId],
    ),
  };
}
