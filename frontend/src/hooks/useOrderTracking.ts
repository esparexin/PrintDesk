'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteTrackedOrderFiles,
  getTrackedOrder,
  updateOrderDownloadConsent,
} from '../lib/api/orders';
import { isRequestAbortedError, toUiErrorMessage } from '../lib/apiClient';
import { useCancelableRead } from './useCancelableRead';

/**
 * Loads private customer order status and manages customer download consent & early file purge.
 */
export function useOrderTracking(trackingToken: string) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const mutationRef = useRef(false);
  const mutationAbortRef = useRef<AbortController | null>(null);

  const loader = useCallback(
    async (signal: AbortSignal) => {
      const result = await getTrackedOrder(trackingToken, { signal });
      setNowMs(Date.now());
      return result;
    },
    [trackingToken],
  );
  const {
    data: order,
    setData: setOrder,
    loading,
    refreshing,
    error,
    errorDetail,
    retry: refresh,
  } = useCancelableRead(loader, 'Unable to load order tracking details.');

  useEffect(() => {
    if (!order) return undefined;
    const timer = globalThis.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => globalThis.clearInterval(timer);
  }, [order]);

  useEffect(() => () => mutationAbortRef.current?.abort(), []);

  const runTrackingMutation = useCallback(
    async (
      setBusy: (b: boolean) => void,
      setErr: (m: string | null) => void,
      fallbackMsg: string,
      action: (signal: AbortSignal) => ReturnType<typeof getTrackedOrder>,
    ): Promise<boolean> => {
      if (mutationRef.current) return false;
      mutationRef.current = true;
      setBusy(true);
      setErr(null);
      const controller = new AbortController();
      mutationAbortRef.current = controller;
      try {
        const updated = await action(controller.signal);
        if (!controller.signal.aborted) {
          setOrder(updated);
          setNowMs(Date.now());
        }
        return !controller.signal.aborted;
      } catch (err) {
        if (!isRequestAbortedError(err) && !controller.signal.aborted) {
          setErr(toUiErrorMessage(err, fallbackMsg));
        }
        return false;
      } finally {
        mutationRef.current = false;
        if (!controller.signal.aborted) setBusy(false);
      }
    },
    [setOrder],
  );

  const updateConsent = useCallback(
    (downloadAuthorized: boolean) =>
      runTrackingMutation(
        setConsentBusy,
        setConsentError,
        'Unable to update file download permission.',
        (signal) => updateOrderDownloadConsent(trackingToken, { downloadAuthorized }, { signal }),
      ),
    [runTrackingMutation, trackingToken],
  );

  const deleteFiles = useCallback(
    () =>
      runTrackingMutation(
        setDeleteBusy,
        setDeleteError,
        'Unable to delete uploaded files right now.',
        (signal) => deleteTrackedOrderFiles(trackingToken, { signal }),
      ),
    [runTrackingMutation, trackingToken],
  );

  return {
    order,
    loading,
    refreshing,
    error,
    errorDetail,
    nowMs,
    refresh,
    consentBusy,
    consentError,
    updateConsent,
    deleteBusy,
    deleteError,
    deleteFiles,
  };
}
