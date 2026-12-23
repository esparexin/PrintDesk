'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ORDER_SSE_EVENT_NAMES,
  OperatorOrderSseEventSchema,
  type OperatorOrderSseEvent,
} from '@printdesk/contracts';
import { buildOperatorOrderEventsUrl } from '../lib/api/operatorOrders';
import type { SseConnectionState } from '../lib/operatorOrderState';

export interface UseOperatorOrderEventsOptions {
  shopId: string | null;
  enabled: boolean;
  active?: boolean;
  onEvent: (event: OperatorOrderSseEvent) => void;
  onReconnect: () => void;
}

export const SSE_IDLE_CLOSE_DELAY_MS = 120_000;
export const SSE_RESYNC_COOLDOWN_MS = 60_000;

/**
 * Maintains one credentialed EventSource subscription per active shop, closing on idle/hidden tabs.
 */
export function useOperatorOrderEvents({
  shopId,
  enabled,
  active = true,
  onEvent,
  onReconnect,
}: UseOperatorOrderEventsOptions): SseConnectionState {
  const [state, setState] = useState<SseConnectionState>('connecting');
  const refs = useRef({ onEvent, onReconnect, active });
  const sourceRef = useRef<EventSource | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const needsResyncRef = useRef(false);
  const lastResyncAtRef = useRef(0);
  const connectRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    Object.assign(refs.current, { onEvent, onReconnect });
  }, [onEvent, onReconnect]);

  const clearIdle = useCallback(() => {
    if (idleTimerRef.current !== null) globalThis.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = null;
  }, []);
  const closeSource = useCallback(() => {
    sourceRef.current?.close();
    sourceRef.current = null;
  }, []);
  const scheduleIdleClose = useCallback(() => {
    if (idleTimerRef.current !== null || !sourceRef.current) return;
    idleTimerRef.current = globalThis.setTimeout(() => {
      idleTimerRef.current = null;
      needsResyncRef.current = true;
      closeSource();
      setState('disconnected');
    }, SSE_IDLE_CLOSE_DELAY_MS);
  }, [closeSource]);

  useEffect(() => {
    if (!enabled || !shopId || typeof window === 'undefined' || typeof EventSource === 'undefined')
      return undefined;

    let closed = false;
    const markOffline = () => {
      needsResyncRef.current = true;
      closeSource();
      setState('offline');
    };
    const handleMessage = (raw: MessageEvent<string>) => {
      if (closed) return;
      try {
        const parsed = OperatorOrderSseEventSchema.safeParse(JSON.parse(raw.data));
        if (!parsed.success || parsed.data.shopId !== shopId) return;
        if (parsed.data.type !== 'connected') return void refs.current.onEvent(parsed.data);
        setState('live');
        if (needsResyncRef.current) {
          needsResyncRef.current = false;
          const now = Date.now();
          if (refs.current.active && now - lastResyncAtRef.current >= SSE_RESYNC_COOLDOWN_MS) {
            lastResyncAtRef.current = now;
            refs.current.onReconnect();
          }
        }
      } catch {
        // Ignore malformed frame safely.
      }
    };
    const connect = () => {
      if (closed || sourceRef.current || document.visibilityState === 'hidden') return;
      if (navigator.onLine === false) return markOffline();
      setState((p) => (p === 'disconnected' || p === 'offline' ? 'reconnecting' : 'connecting'));
      const es = new EventSource(buildOperatorOrderEventsUrl(shopId), { withCredentials: true });
      sourceRef.current = es;
      for (const name of ORDER_SSE_EVENT_NAMES)
        es.addEventListener(name, handleMessage as EventListener);
      es.onopen = () => !closed && setState('live');
      es.onerror = () => {
        if (closed) return;
        needsResyncRef.current = true;
        if (navigator.onLine === false) return markOffline();
        if (es.readyState === EventSource.CLOSED) {
          sourceRef.current = null;
          setState('disconnected');
        } else setState('reconnecting');
      };
    };
    connectRef.current = connect;

    const resumeIfVisible = () => {
      if (refs.current.active && document.visibilityState !== 'hidden') {
        clearIdle();
        connect();
      }
    };
    const onVisibility = () =>
      document.visibilityState === 'hidden' ? scheduleIdleClose() : resumeIfVisible();

    if (refs.current.active && document.visibilityState !== 'hidden')
      void Promise.resolve().then(connect);
    window.addEventListener('offline', markOffline);
    window.addEventListener('online', resumeIfVisible);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      closed = true;
      clearIdle();
      connectRef.current = null;
      closeSource();
      needsResyncRef.current = false;
      window.removeEventListener('offline', markOffline);
      window.removeEventListener('online', resumeIfVisible);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [clearIdle, closeSource, enabled, scheduleIdleClose, shopId]);

  useEffect(() => {
    refs.current.active = active;
    if (!enabled || !shopId) return undefined;
    if (active) {
      clearIdle();
      connectRef.current?.();
    } else scheduleIdleClose();
    return undefined;
  }, [active, clearIdle, enabled, scheduleIdleClose, shopId]);

  return !enabled || !shopId ? 'disconnected' : state;
}
