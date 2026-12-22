'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { logoutSession, selectActiveShop } from '../lib/api/auth';
import { ApiClientError, isRequestAbortedError, toUiErrorMessage } from '../lib/apiClient';
import { retainAuthSyncObserver } from '../lib/authSync';
import {
  clearAuthSessionState,
  commitAuthSession,
  ensureAuthSession,
  getAuthSessionSnapshot,
  revalidateAuthSessionIfStale,
  setAuthSessionError,
  subscribeAuthSession,
} from '../lib/sessionStore';

export interface UseAuthSessionOptions {
  optional?: boolean;
  background?: boolean;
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
  const background = options.background ?? false;

  useEffect(() => {
    if (optional) return undefined;
    void ensureAuthSession({ background });
    return retainAuthSyncObserver({
      onRemoteEvent: (kind) => {
        if (kind === 'SIGNED_OUT') {
          clearAuthSessionState('Signed out in another tab. Please sign in again.', {
            broadcast: false,
            errorKind: 'unauthorized',
          });
          return;
        }
        void ensureAuthSession({ force: true, background });
      },
      onFocusOrVisible: () => revalidateAuthSessionIfStale(undefined, { background }),
      onOnline: () => revalidateAuthSessionIfStale(0, { background }),
    });
  }, [optional, background]);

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
        commitAuthSession(updated, { broadcast: 'SHOP_SWITCHED' });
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
    errorDetail: optional ? null : snapshot.errorDetail,
    backendUnavailable: optional ? false : snapshot.backendUnavailable,
    refreshSession,
    switchShop,
    logout,
  };
}
