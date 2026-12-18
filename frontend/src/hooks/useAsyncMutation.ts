'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiClientError, isRequestAbortedError } from '../lib/apiClient';
import { resolveAuthOrUiError } from '../lib/sessionStore';

/**
 * Coordinates busy/error/notice/fieldErrors state with single-flight duplicate-submission prevention.
 */
export function useAsyncMutation() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const mutatingRef = useRef(false);

  const runMutation = useCallback(async (action: () => Promise<void>, fallback: string) => {
    if (mutatingRef.current) return false;
    mutatingRef.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    setFieldErrors({});
    try {
      await action();
      return true;
    } catch (err) {
      if (!isRequestAbortedError(err)) {
        const msg = resolveAuthOrUiError(err, fallback);
        if (msg) setError(msg);
        if (err instanceof ApiClientError && err.fieldErrors) {
          setFieldErrors({ ...err.fieldErrors });
        }
      }
      return false;
    } finally {
      mutatingRef.current = false;
      setBusy(false);
    }
  }, []);

  const clearFieldError = useCallback((field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  return {
    busy,
    error,
    notice,
    fieldErrors,
    setError,
    setNotice,
    setFieldErrors,
    clearFieldError,
    runMutation,
  };
}

/**
 * Runs a cancellable async load effect whenever enabled and deps change.
 */
export function useAbortableLoad(options: {
  enabled: boolean;
  fallbackError: string;
  onError: (msg: string) => void;
  onDone?: () => void;
  load: (signal: AbortSignal) => Promise<void>;
}) {
  const { enabled, fallbackError, onError, onDone, load } = options;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void (async () => {
      try {
        await load(controller.signal);
      } catch (err) {
        if (!isRequestAbortedError(err) && !controller.signal.aborted) {
          const msg = resolveAuthOrUiError(err, fallbackError);
          if (msg) onError(msg);
        }
      } finally {
        if (!controller.signal.aborted) onDone?.();
      }
    })();
    return () => controller.abort();
  }, [enabled, fallbackError, onError, onDone, load]);
}

/** Coordinates loading/error state on top of useAbortableLoad for /admin data views. */
export function useManagedLoad(
  enabled: boolean,
  fallbackError: string,
  fetcher: (signal: AbortSignal) => Promise<void>,
) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const onDone = useCallback(() => setLoading(false), []);
  const load = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      await fetcher(signal);
    },
    [fetcher],
  );
  useAbortableLoad({ enabled, fallbackError, onError: setLoadError, onDone, load });
  return { loading, loadError };
}
