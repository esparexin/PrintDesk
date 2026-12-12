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
  onEvent: (event: OperatorOrderSseEvent) => void;
  onReconnect: () => void;
}

/**
 * Maintains one credentialed EventSource subscription per active shop and closes cleanly on switch/unmount.
 */
export function useOperatorOrderEvents({
  shopId,
  enabled,
  onEvent,
  onReconnect,
}: UseOperatorOrderEventsOptions): SseConnectionState {
  const [state, setState] = useState<SseConnectionState>('connecting');
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);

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
    let source: EventSource | null = null;
    let needsResync = false;

    const handleMessage = (raw: MessageEvent<string>) => {
      if (closed) return;
      try {
        const parsed = OperatorOrderSseEventSchema.safeParse(JSON.parse(raw.data));
        if (!parsed.success || parsed.data.shopId !== shopId) return;
        if (parsed.data.type === 'connected') {
          setState('live');
          if (needsResync) {
            needsResync = false;
            onReconnectRef.current();
          }
          return;
        }
        onEventRef.current(parsed.data);
      } catch {
        // Ignore malformed frame safely.
      }
    };

    const connect = () => {
      if (closed) return;
      if (navigator.onLine === false) {
        needsResync = true;
        setState('offline');
        return;
      }
      setState((prev) =>
        prev === 'disconnected' || prev === 'offline' ? 'reconnecting' : 'connecting',
      );
      source?.close();
      const es = new EventSource(buildOperatorOrderEventsUrl(shopId), { withCredentials: true });
      source = es;
      for (const name of ORDER_SSE_EVENT_NAMES) {
        es.addEventListener(name, handleMessage as EventListener);
      }
      es.onopen = () => {
        if (!closed) setState('live');
      };
      es.onerror = () => {
        if (closed) return;
        needsResync = true;
        if (navigator.onLine === false) {
          es.close();
          setState('offline');
        } else if (es.readyState === EventSource.CLOSED) {
          setState('disconnected');
        } else {
          setState('reconnecting');
        }
      };
    };

    const onOffline = () => {
      needsResync = true;
      source?.close();
      setState('offline');
    };
    const onOnline = () => connect();

    void Promise.resolve().then(() => connect());
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      closed = true;
      source?.close();
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [enabled, shopId]);

  return !enabled || !shopId ? 'disconnected' : state;
}
