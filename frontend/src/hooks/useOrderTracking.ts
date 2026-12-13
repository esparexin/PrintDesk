'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getTrackedOrder, updateOrderDownloadConsent } from '../lib/api/orders';
import { isRequestAbortedError, toUiErrorMessage } from '../lib/apiClient';
import { useCancelableRead } from './useCancelableRead';

/**
 * Loads private customer order status and manages customer download consent mutations.
 */
export function useOrderTracking(trackingToken: string) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const consentBusyRef = useRef(false);
  const consentAbortRef = useRef<AbortController | null>(null);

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
    retry: refresh,
  } = useCancelableRead(loader, 'Unable to load order tracking details.');

  useEffect(() => {
    if (!order) return undefined;
    const timer = globalThis.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => globalThis.clearInterval(timer);
  }, [order]);

  useEffect(() => () => consentAbortRef.current?.abort(), []);

  const updateConsent = useCallback(
    async (downloadAuthorized: boolean) => {
      if (consentBusyRef.current) return;
      consentBusyRef.current = true;
      setConsentBusy(true);
      setConsentError(null);
      const controller = new AbortController();
      consentAbortRef.current = controller;
      try {
        const updated = await updateOrderDownloadConsent(
          trackingToken,
          { downloadAuthorized },
          { signal: controller.signal },
        );
        if (!controller.signal.aborted) {
          setOrder(updated);
          setNowMs(Date.now());
        }
      } catch (err) {
        if (!isRequestAbortedError(err) && !controller.signal.aborted) {
          setConsentError(toUiErrorMessage(err, 'Unable to update file download permission.'));
        }
      } finally {
        consentBusyRef.current = false;
        if (!controller.signal.aborted) setConsentBusy(false);
      }
    },
    [setOrder, trackingToken],
  );

  return {
    order,
    loading,
    refreshing,
    error,
    nowMs,
    refresh,
    consentBusy,
    consentError,
    updateConsent,
  };
}
