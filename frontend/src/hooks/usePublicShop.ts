'use client';

import { useEffect, useState } from 'react';
import type { PublicShopDto } from '@printdesk/contracts';
import { getPublicShop } from '../lib/api/shops';
import { toUiErrorMessage } from '../lib/apiClient';

/**
 * Loads non-sensitive public shop details by permanent storefront slug.
 */
export function usePublicShop(shopSlug: string) {
  const [shop, setShop] = useState<PublicShopDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
  }, [shopSlug]);

  return { shop, loading, error };
}
