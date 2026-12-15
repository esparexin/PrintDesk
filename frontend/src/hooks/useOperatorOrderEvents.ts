'use client';

import { useEffect, useRef, useState } from 'react';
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

export const SSE_IDLE_CLOSE_DELAY_MS = 30_000;

/**
 * Maintains one credentialed EventSource subscription per active shop, closing after idle tab switches.
 */
export function useOperatorOrderEvents({
  shopId,
  enabled,
  active = true,
  onEvent,
  onReconnect,
}: UseOperatorOrderEventsOptions): SseConnectionState {
  const [state, setState] = useState<SseConnectionState>('connecting');
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);
  const activeRef = useRef(active);
  const sourceRef = useRef<EventSource | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const needsResyncRef = useRef(false);
  const connectRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onEventRef.current = onEvent;
    onReconnectRef.current = onReconnect;
  }, [onEvent, onReconnect]);

  useEffect(() => {
    if (
      !enabled ||
      !shopId ||
      typeof window === 'undefined' ||
      typeof EventSource === 'undefined'
    ) {
      return undefined;
    }

    let closed = false;
    const closeSource = () => {
      sourceRef.current?.close();
      sourceRef.current = null;
    };
    const handleMessage = (raw: MessageEvent<string>) => {
      if (closed) return;
      try {
        const parsed = OperatorOrderSseEventSchema.safeParse(JSON.parse(raw.data));
        if (!parsed.success || parsed.data.shopId !== shopId) return;
        if (parsed.data.type !== 'connected') return void onEventRef.current(parsed.data);
        setState('live');
        if (needsResyncRef.current) {
          needsResyncRef.current = false;
          onReconnectRef.current();
        }
      } catch {
        // Ignore malformed frame safely.
      }
    };
    const connect = () => {
      if (closed || sourceRef.current) return;
      if (navigator.onLine === false) {
        needsResyncRef.current = true;
        return void setState('offline');
      }
      setState((p) => (p === 'disconnected' || p === 'offline' ? 'reconnecting' : 'connecting'));
      const es = new EventSource(buildOperatorOrderEventsUrl(shopId), { withCredentials: true });
      sourceRef.current = es;
      for (const name of ORDER_SSE_EVENT_NAMES)
        es.addEventListener(name, handleMessage as EventListener);
      es.onopen = () => {
        if (!closed) setState('live');
      };
      es.onerror = () => {
        if (closed) return;
        needsResyncRef.current = true;
        if (navigator.onLine === false) {
          closeSource();
          setState('offline');
        } else if (es.readyState === EventSource.CLOSED) {
          sourceRef.current = null;
          setState('disconnected');
        } else setState('reconnecting');
      };
    };
    connectRef.current = connect;

    const onOffline = () => {
      needsResyncRef.current = true;
      closeSource();
      setState('offline');
    };
    const onOnline = () => {
      if (activeRef.current) connect();
    };

    if (activeRef.current) void Promise.resolve().then(() => connect());
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      closed = true;
      if (idleTimerRef.current !== null) globalThis.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
      connectRef.current = null;
      closeSource();
      needsResyncRef.current = false;
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [enabled, shopId]);

  useEffect(() => {
    activeRef.current = active;
    if (!enabled || !shopId) return undefined;
    if (active) {
      if (idleTimerRef.current !== null) globalThis.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
      if (!sourceRef.current) connectRef.current?.();
      return undefined;
    }
    if (idleTimerRef.current === null && sourceRef.current) {
      idleTimerRef.current = globalThis.setTimeout(() => {
        idleTimerRef.current = null;
        needsResyncRef.current = true;
        sourceRef.current?.close();
        sourceRef.current = null;
        setState('disconnected');
      }, SSE_IDLE_CLOSE_DELAY_MS);
    }
    return undefined;
  }, [active, enabled, shopId]);

  return !enabled || !shopId ? 'disconnected' : state;
}
