'use client';

import { useCallback, useRef, useState } from 'react';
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
