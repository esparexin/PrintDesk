import type { OperatorOrderSseEvent } from '@printdesk/contracts';
import type { MongoOrderPersistence } from '@printdesk/server-core';
import { toOperatorOrderFileDto, toOperatorOrderSummaryDto } from './operatorOrder.service.js';

export type OrderSseListener = (event: OperatorOrderSseEvent) => void;

export interface OrderEventsBrokerOptions {
  orders?: Pick<
    MongoOrderPersistence['orders'],
    'listUpdatedOrdersSince' | 'listUpdatedOrderFilesSince'
  >;
  pollIntervalMs?: number;
  pollFileUpdates?: boolean;
  now?: () => Date;
}

interface ShopChannel {
  listeners: Set<OrderSseListener>;
  timer: ReturnType<typeof setInterval> | null;
  lastOrderCursorMs: number;
  lastFileCursorMs: number;
  recentKeys: Map<string, number>;
  polling: boolean;
}

const DEFAULT_POLL_INTERVAL_MS = 10_000;
const CHANGE_BATCH_LIMIT = 25;
const RECENT_KEY_TTL_MS = 10_000;

/**
 * Broadcasts shop-scoped order/file SSE events and polls DB changes only while subscribers exist.
 */
export function createOrderEventsBroker(options: OrderEventsBrokerOptions = {}) {
  const getNow = options.now ?? (() => new Date());
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const channels = new Map<string, ShopChannel>();

  function emit(shopId: string, event: OperatorOrderSseEvent, dedupeKey?: string): void {
    const channel = channels.get(shopId);
    if (!channel) return;
    const nowMs = getNow().getTime();
    if (dedupeKey) {
      for (const [k, exp] of channel.recentKeys) {
        if (exp <= nowMs) channel.recentKeys.delete(k);
      }
      if ((channel.recentKeys.get(dedupeKey) ?? 0) > nowMs) return;
      channel.recentKeys.set(dedupeKey, nowMs + RECENT_KEY_TTL_MS);
    }
    for (const listener of channel.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore broken individual subscriber write errors; socket close cleans up listener.
      }
    }
  }

  async function pollShopChanges(shopId: string, channel: ShopChannel): Promise<void> {
    if (!options.orders || channel.polling || channel.listeners.size === 0) return;
    channel.polling = true;
    try {
      const scanStartMs = getNow().getTime();
      const pollFiles = options.pollFileUpdates ?? true;
      const [updatedOrders, updatedFiles] = await Promise.all([
        options.orders.listUpdatedOrdersSince(
          shopId,
          new Date(channel.lastOrderCursorMs),
          CHANGE_BATCH_LIMIT,
        ),
        pollFiles
          ? options.orders.listUpdatedOrderFilesSince(
              shopId,
              new Date(channel.lastFileCursorMs),
              CHANGE_BATCH_LIMIT,
            )
          : Promise.resolve([]),
      ]);

      for (const order of updatedOrders) {
        emit(
          shopId,
          {
            type: 'order.updated',
            shopId,
            order: toOperatorOrderSummaryDto(order, order.filesCount),
          },
          `order:${order.id}:${order.status}:${order.downloadAuthorized}`,
        );
      }
      for (const file of updatedFiles) {
        emit(
          shopId,
          {
            type: 'order.file_updated',
            shopId,
            orderId: file.orderId,
            file: toOperatorOrderFileDto(file),
          },
          `file:${file.id}:${file.scanStatus}:${file.stage ?? ''}`,
        );
      }
      channel.lastOrderCursorMs = Math.max(channel.lastOrderCursorMs, scanStartMs);
      channel.lastFileCursorMs = Math.max(channel.lastFileCursorMs, scanStartMs);
    } catch {
      // Skip transient poll errors; next tick or client reconnect recovers cleanly.
    } finally {
      channel.polling = false;
    }
  }

  return {
    publish(event: OperatorOrderSseEvent): void {
      const channel = channels.get(event.shopId);
      if (channel && (event.type === 'order.created' || event.type === 'order.updated')) {
        channel.lastOrderCursorMs = Math.max(channel.lastOrderCursorMs, getNow().getTime());
      }
      const key =
        event.type === 'order.updated'
          ? `order:${event.order.id}:${event.order.status}:${event.order.downloadAuthorized}`
          : event.type === 'order.file_updated'
            ? `file:${event.file.id}:${event.file.scanStatus}:${event.file.stage ?? ''}`
            : undefined;
      emit(event.shopId, event, key);
    },

    subscribe(shopId: string, listener: OrderSseListener): () => void {
      let channel = channels.get(shopId);
      if (!channel) {
        const startMs = getNow().getTime();
        channel = {
          listeners: new Set(),
          timer: null,
          lastOrderCursorMs: startMs,
          lastFileCursorMs: startMs,
          recentKeys: new Map(),
          polling: false,
        };
        if (options.orders && pollIntervalMs > 0) {
          const timer = globalThis.setInterval(
            () => void pollShopChanges(shopId, channel!),
            pollIntervalMs,
          );
          timer.unref?.();
          channel.timer = timer;
        }
        channels.set(shopId, channel);
      }

      channel.listeners.add(listener);
      return () => {
        const active = channels.get(shopId);
        if (!active) return;
        active.listeners.delete(listener);
        if (active.listeners.size === 0) {
          if (active.timer) globalThis.clearInterval(active.timer);
          channels.delete(shopId);
        }
      };
    },

    activeSubscriberCount(shopId?: string): number {
      if (shopId) return channels.get(shopId)?.listeners.size ?? 0;
      let total = 0;
      for (const ch of channels.values()) total += ch.listeners.size;
      return total;
    },

    closeAll(): void {
      for (const ch of channels.values()) {
        if (ch.timer) globalThis.clearInterval(ch.timer);
        ch.listeners.clear();
      }
      channels.clear();
    },
  };
}

export type OrderEventsBroker = ReturnType<typeof createOrderEventsBroker>;
