'use client';

import { useCallback, useEffect, useState } from 'react';
import { isRequestAbortedError, toUiErrorMessage } from '../lib/apiClient';

/**
 * Shared abort-safe query hook with manual retry/refresh counter and sanitized error output.
 */
export function useCancelableRead<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  fallbackError: string,
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt((prev) => prev + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      if (attempt === 0) setLoading(true);
      else setRefreshing(true);
      setError(null);
      setErrorDetail(null);
      try {
        const result = await loader(controller.signal);
        if (!controller.signal.aborted) setData(result);
      } catch (err) {
        if (isRequestAbortedError(err) || controller.signal.aborted) return;
        setData(null);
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
