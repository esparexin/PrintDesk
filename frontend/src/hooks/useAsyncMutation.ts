'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { isRequestAbortedError } from '../lib/apiClient';
import { resolveAuthOrUiError } from '../lib/sessionStore';

/**
 * Coordinates busy/error/notice state with single-flight duplicate-submission prevention.
 */
export function useAsyncMutation() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const mutatingRef = useRef(false);

  const runMutation = useCallback(async (action: () => Promise<void>, fallback: string) => {
    if (mutatingRef.current) return false;
    mutatingRef.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      return true;
    } catch (err) {
      if (!isRequestAbortedError(err)) {
        const msg = resolveAuthOrUiError(err, fallback);
        if (msg) setError(msg);
      }
      return false;
    } finally {
      mutatingRef.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, error, notice, setError, setNotice, runMutation };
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
