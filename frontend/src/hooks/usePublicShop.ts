'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PublicShopDto } from '@printdesk/contracts';
import { getPublicShop } from '../lib/api/shops';
import { toUiErrorMessage } from '../lib/apiClient';

/**
 * Loads non-sensitive public shop details by permanent storefront slug with retry support.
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
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getPublicShop(shopSlug);
        if (!cancelled) {
          setShop(data);
        }
      } catch (err) {
        if (!cancelled) {
          setShop(null);
          setError(toUiErrorMessage(err, 'Shop not found.'));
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
  }, [shopSlug, attempt]);

  return { shop, loading, error, retry };
}
