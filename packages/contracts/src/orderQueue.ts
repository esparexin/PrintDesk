import { z } from 'zod';
import { PaginationQuerySchema } from './api.js';
import { OrderStatusSchema, type OrderStatus } from './status.js';

export const OPERATOR_ORDER_EXPIRY_MODES = ['only', 'exclude'] as const;
export const OperatorOrderExpiryModeSchema = z.enum(OPERATOR_ORDER_EXPIRY_MODES);
export type OperatorOrderExpiryMode = z.infer<typeof OperatorOrderExpiryModeSchema>;

export const OPERATOR_ORDER_QUEUE_FILTERS = [
  'RECEIVED',
  'IN_PROGRESS',
  'READY_FOR_PICKUP',
  'COLLECTED',
  'EXPIRED',
  'ALL',
] as const;
export const OperatorOrderQueueFilterSchema = z.enum(OPERATOR_ORDER_QUEUE_FILTERS);
export type OperatorOrderQueueFilter = z.infer<typeof OperatorOrderQueueFilterSchema>;

export const DEFAULT_OPERATOR_ORDER_QUEUE_FILTER: OperatorOrderQueueFilter = 'RECEIVED';

export const OperatorOrderListQuerySchema = PaginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  status: OrderStatusSchema.optional(),
  expired: OperatorOrderExpiryModeSchema.optional(),
});
export type OperatorOrderListQuery = z.infer<typeof OperatorOrderListQuerySchema>;

/** Converts UI queue filter state into the shared backend query contract. */
export function toOperatorOrderListQuery(input: {
  page: number;
  limit: number;
  q?: string;
  queueFilter: OperatorOrderQueueFilter;
}): OperatorOrderListQuery {
  const trimmedQuery = input.q?.trim();
  const base: OperatorOrderListQuery = {
    page: input.page,
    limit: input.limit,
    ...(trimmedQuery ? { q: trimmedQuery } : {}),
  };
  if (input.queueFilter === 'EXPIRED') {
    return { ...base, expired: 'only' };
  }
  if (input.queueFilter === 'ALL') {
    return base;
  }
  return { ...base, status: input.queueFilter, expired: 'exclude' };
}

/** Evaluates whether an order summary matches the active queue filter, expiry window, and search text. */
export function matchesOperatorOrderQueueFilter(
  order: {
    orderNumber: string;
    customerName: string;
    status: OrderStatus;
    expiresAt: string;
  },
  queueFilter: OperatorOrderQueueFilter,
  queryText?: string,
  nowMs: number = Date.now(),
): boolean {
  const expiresAtMs = Date.parse(order.expiresAt);
  const expired = !Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs;
  if (queueFilter === 'EXPIRED') {
    if (!expired) return false;
  } else if (queueFilter !== 'ALL') {
    if (expired || order.status !== queueFilter) return false;
  }
  const q = queryText?.trim().toLowerCase() ?? '';
  if (!q) return true;
  return (
    order.orderNumber.toLowerCase().includes(q) || order.customerName.toLowerCase().includes(q)
  );
}
