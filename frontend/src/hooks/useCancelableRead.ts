'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { isRequestAbortedError, toUiErrorMessage } from '../lib/apiClient';

/**
 * Shared abort-safe query hook that preserves previously loaded data on refresh failures.
 */
export function useCancelableRead<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  fallbackError: string,
) {
  const [data, setDataState] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const prevLoaderRef = useRef<typeof loader | null>(null);
  const hasDataRef = useRef(false);

  const setData = useCallback((next: T | null) => {
    hasDataRef.current = next !== null;
    setDataState(next);
  }, []);

  const retry = useCallback(() => setAttempt((prev) => prev + 1), []);

  useEffect(() => {
    const loaderChanged = prevLoaderRef.current !== loader;
    prevLoaderRef.current = loader;
    const controller = new AbortController();
    void (async () => {
      if (loaderChanged || !hasDataRef.current) {
        if (loaderChanged) {
          hasDataRef.current = false;
          setDataState(null);
        }
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);
      setErrorDetail(null);
      try {
        const result = await loader(controller.signal);
        if (!controller.signal.aborted) {
          hasDataRef.current = true;
          setDataState(result);
        }
      } catch (err) {
        if (isRequestAbortedError(err) || controller.signal.aborted) return;
        setError(toUiErrorMessage(err, fallbackError));
        setErrorDetail(err);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();

    return () => controller.abort();
  }, [attempt, fallbackError, loader]);

  return { data, setData, loading, refreshing, error, errorDetail, retry };
}
