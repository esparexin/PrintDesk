'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PublicShopDto } from '@printdesk/contracts';
import { getPublicShop } from '../lib/api/shops';
import { isRequestAbortedError, toUiErrorMessage } from '../lib/apiClient';

/**
 * Loads non-sensitive public shop details by permanent storefront slug with request cancellation and retry.
 */
export function usePublicShop(shopSlug: string) {
  const [shop, setShop] = useState<PublicShopDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setAttempt((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getPublicShop(shopSlug, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setShop(data);
        }
      } catch (err) {
        if (isRequestAbortedError(err) || controller.signal.aborted) return;
        setShop(null);
        setError(toUiErrorMessage(err, 'Shop not found.'));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [shopSlug, attempt]);

  return { shop, loading, error, retry };
}
