'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  LayoutPrintStatus,
  SavedLayoutDetailDto,
  SavedLayoutSummaryDto,
} from '@printdesk/contracts';
import {
  deleteOrderSavedLayout,
  getOrderSavedLayout,
  listOrderSavedLayouts,
  updateOrderSavedLayoutStatus,
} from '../lib/api/savedLayouts';
import { isRequestAbortedError } from '../lib/apiClient';
import { toOperatorErrorMessage } from '../lib/operatorOrderState';
import { resolveAuthOrUiError } from '../lib/sessionStore';

/**
 * Lightweight SavedLayouts hook for order detail inspection without loading editor/canvas bundles.
 */
export function useOrderSavedLayouts(
  shopId: string,
  orderId: string | null,
  hasCleanImages: boolean,
  orderExpired: boolean,
) {
  const enabled = Boolean(orderId && hasCleanImages && !orderExpired);
  const queryKey = enabled ? `${shopId}:${orderId}` : '';
  const [layouts, setLayouts] = useState<SavedLayoutSummaryDto[]>([]);
  const [settledKey, setSettledKey] = useState('');
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!orderId || !enabled) return;
    const ctrl = new AbortController();
    try {
      const res = await listOrderSavedLayouts(shopId, orderId, ctrl.signal);
      setLayouts(res.items);
      setError(null);
    } catch (err) {
      if (!isRequestAbortedError(err)) {
        setError(resolveAuthOrUiError(err, toOperatorErrorMessage(err, 'Unable to load layouts.')));
      }
    } finally {
      setSettledKey(`${shopId}:${orderId}`);
    }
  }, [enabled, orderId, shopId]);

  useEffect(() => {
    if (!orderId || !enabled) return;
    const ctrl = new AbortController();
    void listOrderSavedLayouts(shopId, orderId, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) {
          setLayouts(res.items);
          setError(null);
        }
      })
      .catch((err) => {
        if (!ctrl.signal.aborted && !isRequestAbortedError(err)) {
          setError(
            resolveAuthOrUiError(err, toOperatorErrorMessage(err, 'Unable to load layouts.')),
          );
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setSettledKey(`${shopId}:${orderId}`);
      });
    return () => ctrl.abort();
  }, [enabled, orderId, shopId]);

  const loadLayoutDetail = useCallback(
    async (layoutId: string): Promise<SavedLayoutDetailDto | null> => {
      if (!orderId || orderExpired) return null;
      try {
        return await getOrderSavedLayout(shopId, orderId, layoutId);
      } catch (err) {
        setError(resolveAuthOrUiError(err, toOperatorErrorMessage(err, 'Unable to open layout.')));
        return null;
      }
    },
    [orderExpired, orderId, shopId],
  );

  const togglePrintStatus = useCallback(
    async (layoutId: string, nextStatus: LayoutPrintStatus) => {
      if (!orderId || orderExpired) return;
      setMutatingId(layoutId);
      try {
        const updated = await updateOrderSavedLayoutStatus(shopId, orderId, layoutId, {
          printStatus: nextStatus,
        });
        setLayouts((prev) => prev.map((l) => (l.id === layoutId ? updated : l)));
      } catch (err) {
        setError(resolveAuthOrUiError(err, toOperatorErrorMessage(err, 'Status update failed.')));
      } finally {
        setMutatingId(null);
      }
    },
    [orderExpired, orderId, shopId],
  );

  const removeLayout = useCallback(
    async (layoutId: string) => {
      if (!orderId || orderExpired) return;
      setMutatingId(layoutId);
      try {
        await deleteOrderSavedLayout(shopId, orderId, layoutId);
        setLayouts((prev) => prev.filter((l) => l.id !== layoutId));
      } catch (err) {
        setError(resolveAuthOrUiError(err, toOperatorErrorMessage(err, 'Delete failed.')));
      } finally {
        setMutatingId(null);
      }
    },
    [orderExpired, orderId, shopId],
  );

  return {
    layouts: enabled ? layouts : [],
    loading: enabled && settledKey !== queryKey,
    mutatingId,
    error: enabled ? error : null,
    refresh,
    loadLayoutDetail,
    togglePrintStatus,
    removeLayout,
  };
}
