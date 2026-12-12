'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AuthSessionResponse } from '@printdesk/contracts';
import { getAuthSession, logoutSession, selectActiveShop } from '../lib/api/auth';
import { toUiErrorMessage } from '../lib/apiClient';

/**
 * Manages authenticated operator session state, shop switching, and logout.
 */
export function useAuthSession() {
  const [session, setSession] = useState<AuthSessionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAuthSession();
      setSession(data);
    } catch (err) {
      setError(toUiErrorMessage(err, 'Unable to verify session.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await getAuthSession();
        if (!cancelled) {
          setSession(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(toUiErrorMessage(err, 'Unable to verify session.'));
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
  }, []);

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
    refreshSession,
    switchShop,
    logout,
  };
}
