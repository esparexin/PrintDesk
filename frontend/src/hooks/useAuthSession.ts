'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { logoutSession, selectActiveShop } from '../lib/api/auth';
import { ApiClientError, isRequestAbortedError, toUiErrorMessage } from '../lib/apiClient';
import {
  clearAuthSessionState,
  commitAuthSession,
  ensureAuthSession,
  getAuthSessionSnapshot,
  setAuthSessionError,
  subscribeAuthSession,
} from '../lib/sessionStore';

export interface UseAuthSessionOptions {
  optional?: boolean;
}

/**
 * Consumes the single authoritative client auth session store across navigation, auth, and workspace views.
 */
export function useAuthSession(options: UseAuthSessionOptions = {}) {
  const snapshot = useSyncExternalStore(
    subscribeAuthSession,
    getAuthSessionSnapshot,
    getAuthSessionSnapshot,
  );
  const switchControllerRef = useRef<AbortController | null>(null);
  const actionBusyRef = useRef(false);

  const optional = options.optional ?? false;

  useEffect(() => {
    if (!optional) {
      void ensureAuthSession();
    }
  }, [optional]);

  useEffect(
    () => () => {
      switchControllerRef.current?.abort();
    },
    [],
  );

  const refreshSession = useCallback(async () => {
    await ensureAuthSession({ force: true });
  }, []);

  const switchShop = useCallback(async (shopId: string) => {
    switchControllerRef.current?.abort();
    const controller = new AbortController();
    switchControllerRef.current = controller;
    setAuthSessionError(null);
    try {
      const updated = await selectActiveShop({ shopId }, { signal: controller.signal });
      if (!controller.signal.aborted) {
        commitAuthSession(updated);
      }
    } catch (err) {
      if (isRequestAbortedError(err)) return;
      if (err instanceof ApiClientError && err.statusCode === 401) {
        clearAuthSessionState(toUiErrorMessage(err, 'Session expired. Please sign in again.'));
        return;
      }
      setAuthSessionError(toUiErrorMessage(err, 'Unable to switch active shop.'));
    } finally {
      if (switchControllerRef.current === controller) {
        switchControllerRef.current = null;
      }
    }
  }, []);

  const logout = useCallback(async () => {
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;
    setAuthSessionError(null);
    try {
      await logoutSession();
      clearAuthSessionState();
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        clearAuthSessionState();
        return;
      }
      setAuthSessionError(toUiErrorMessage(err, 'Sign out failed.'));
    } finally {
      actionBusyRef.current = false;
    }
  }, []);

  return {
    session: snapshot.session,
    loading: optional ? false : snapshot.loading,
    error: optional ? null : snapshot.error,
    errorKind: optional ? null : snapshot.errorKind,
    backendUnavailable: optional ? false : snapshot.backendUnavailable,
    refreshSession,
    switchShop,
    logout,
  };
}
