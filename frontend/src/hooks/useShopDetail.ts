'use client';

import { useCallback, useRef, useState } from 'react';
import type { ShopDetailDto, ShopMemberDto } from '@printdesk/contracts';
import { getShopDetail } from '../lib/api/shops';
import { updateShopSummaryInSession } from '../lib/sessionStore';
import { useAbortableLoad } from './useAsyncMutation';

/** Loads and synchronizes the active shop's authoritative details and member list. */
export function useShopDetail(
  activeShopId: string | null,
  setError: (msg: string | null) => void,
  setNotice: (msg: string | null) => void,
) {
  const [shopDetail, setShopDetail] = useState<ShopDetailDto | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailNonce, setDetailNonce] = useState(0);
  const authoritativeRef = useRef<ShopDetailDto | null>(null);

  const refreshDetail = useCallback(() => {
    authoritativeRef.current = null;
    setDetailNonce((n) => n + 1);
  }, []);

  const commitDetail = useCallback(
    (next: ShopDetailDto, message?: string) => {
      authoritativeRef.current = next;
      setShopDetail(next);
      updateShopSummaryInSession(next);
      if (message) setNotice(message);
    },
    [setNotice],
  );

  const commitMembers = useCallback(
    (members: ShopMemberDto[], message: string) => {
      setShopDetail((prev) => {
        const next = prev ? { ...prev, members } : prev;
        if (next) authoritativeRef.current = next;
        return next;
      });
      setNotice(message);
    },
    [setNotice],
  );

  const loadDetail = useCallback(
    async (signal: AbortSignal) => {
      void detailNonce;
      if (!activeShopId || authoritativeRef.current?.id === activeShopId) return;
      setShopDetail((prev) => (prev?.id === activeShopId ? prev : null));
      setLoadingDetail(true);
      setError(null);
      const detail = await getShopDetail(activeShopId, { signal });
      authoritativeRef.current = detail;
      setShopDetail(detail);
    },
    [activeShopId, detailNonce, setError],
  );

  const doneLoading = useCallback(() => setLoadingDetail(false), []);

  useAbortableLoad({
    enabled: Boolean(activeShopId),
    fallbackError: 'Unable to load shop workspace.',
    onError: setError,
    onDone: doneLoading,
    load: loadDetail,
  });

  return {
    shopDetail: activeShopId ? shopDetail : null,
    loadingDetail,
    refreshDetail,
    commitDetail,
    commitMembers,
  };
}
