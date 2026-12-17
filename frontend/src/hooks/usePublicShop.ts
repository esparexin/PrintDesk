'use client';

import { useCallback } from 'react';
import { getPublicShop } from '../lib/api/shops';
import { useCancelableRead } from './useCancelableRead';

/**
 * Loads non-sensitive public shop details by permanent storefront slug with cancellation and retry.
 */
export function usePublicShop(shopSlug: string) {
  const loader = useCallback(
    (signal: AbortSignal) => getPublicShop(shopSlug, { signal }),
    [shopSlug],
  );
  const {
    data: shop,
    loading,
    error,
    errorDetail,
    retry,
  } = useCancelableRead(loader, 'Shop not found.');
  return { shop, loading, error, errorDetail, retry };
}
