'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AuthSessionResponse } from '@printdesk/contracts';
import { getAuthSession, logoutSession, selectActiveShop } from '../lib/api/auth';
import { isApiConfigured, toUiErrorMessage } from '../lib/apiClient';

const SERVICE_UNAVAILABLE_MESSAGE =
  'Account service is temporarily unavailable. Please try again shortly.';

/**
 * Manages authenticated operator session state, distinguishing unreachable backend services from signed-out state.
 */
export function useAuthSession() {
  const apiReady = isApiConfigured();
  const [session, setSession] = useState<AuthSessionResponse | null>(null);
  const [loading, setLoading] = useState(apiReady);
  const [error, setError] = useState<string | null>(apiReady ? null : SERVICE_UNAVAILABLE_MESSAGE);
  const [backendUnavailable, setBackendUnavailable] = useState(!apiReady);

  const refreshSession = useCallback(async () => {
    if (!isApiConfigured()) {
      setSession(null);
      setBackendUnavailable(true);
      setError(SERVICE_UNAVAILABLE_MESSAGE);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setBackendUnavailable(false);
    try {
      const data = await getAuthSession();
      setSession(data);
    } catch (err) {
      setSession(null);
      setBackendUnavailable(true);
      setError(toUiErrorMessage(err, SERVICE_UNAVAILABLE_MESSAGE));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!apiReady) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const data = await getAuthSession();
        if (!cancelled) {
          setSession(data);
          setBackendUnavailable(false);
        }
      } catch (err) {
        if (!cancelled) {
          setSession(null);
          setBackendUnavailable(true);
          setError(toUiErrorMessage(err, SERVICE_UNAVAILABLE_MESSAGE));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiReady]);

  const switchShop = useCallback(async (shopId: string) => {
    setError(null);
    try {
      const updated = await selectActiveShop({ shopId });
      setSession(updated);
    } catch (err) {
      setError(toUiErrorMessage(err, 'Unable to switch active shop.'));
    }
  }, []);

  const logout = useCallback(async () => {
    setError(null);
    try {
      await logoutSession();
      setSession({
        authenticated: false,
        user: null,
        activeShopId: null,
        memberships: [],
        csrfToken: null,
      });
    } catch (err) {
      setError(toUiErrorMessage(err, 'Sign out failed.'));
    }
  }, []);

  return {
    session,
    loading,
    error,
    backendUnavailable,
    refreshSession,
    switchShop,
    logout,
  };
}
