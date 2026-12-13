'use client';

import { useCallback, useState } from 'react';
import type { ShopActivityItemDto } from '@printdesk/contracts';
import { listShopActivity } from '../lib/api/shops';
import { resolveAuthOrUiError } from '../lib/sessionStore';
import { useAbortableLoad } from './useAsyncMutation';

/**
 * Loads and paginates owner-visible shop audit and order activity timelines.
 */
export function useShopActivity(shopId: string | null, enabled: boolean) {
  const [items, setItems] = useState<ShopActivityItemDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled && Boolean(shopId));
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = useState(0);

  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!shopId) return;
      const res = await listShopActivity(shopId, { limit: 20, signal });
      if (!signal.aborted && reloadSeq >= 0) {
        setItems(res.items);
        setNextCursor(res.nextCursor);
        setError(null);
      }
    },
    [shopId, reloadSeq],
  );

  const done = useCallback(() => setLoading(false), []);

  useAbortableLoad({
    enabled: Boolean(enabled && shopId),
    fallbackError: 'Unable to load shop activity.',
    onError: setError,
    onDone: done,
    load,
  });

  const refresh = useCallback(() => {
    if (!enabled || !shopId) return;
    setLoading(true);
    setReloadSeq((n) => n + 1);
  }, [enabled, shopId]);

  const loadMore = useCallback(async () => {
    if (!enabled || !shopId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const res = await listShopActivity(shopId, { limit: 20, cursor: nextCursor });
      setItems((prev) => [...prev, ...res.items]);
      setNextCursor(res.nextCursor);
    } catch (err) {
      const msg = resolveAuthOrUiError(err, 'Unable to load older activity.');
      if (msg) setError(msg);
    } finally {
      setLoadingMore(false);
    }
  }, [enabled, shopId, nextCursor, loadingMore]);

  return { items, nextCursor, loading, loadingMore, error, refresh, loadMore };
}
