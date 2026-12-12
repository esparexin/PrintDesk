'use client';

import { useCallback, useEffect, useState } from 'react';
import { getTrackedOrder } from '../lib/api/orders';
import { useCancelableRead } from './useCancelableRead';

/**
 * Loads private customer order status with cancellation, manual refresh, and local countdown tick.
 */
export function useOrderTracking(trackingToken: string) {
  const [nowMs, setNowMs] = useState(() => Date.now());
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

  return { order, loading, refreshing, error, nowMs, refresh };
}
