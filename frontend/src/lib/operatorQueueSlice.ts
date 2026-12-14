import type {
  OperatorOrderListResponse,
  OperatorOrderSseEvent,
  OperatorOrderSummaryDto,
  PaginationMeta,
} from '@printdesk/contracts';
import { listShopOrders } from './api/operatorOrders';
import { isRequestAbortedError } from './apiClient';
import {
  applySseEventToQueue,
  reconcileQueueOrderUpdate,
  toOperatorErrorMessage,
  toOperatorListQuery,
  type OperatorQueueFilterState,
} from './operatorOrderState';
import { resolveAuthOrUiError } from './sessionStore';

export interface OperatorBanner {
  tone: 'success' | 'error' | 'info';
  message: string;
}

export interface QueueSliceState {
  orders: OperatorOrderSummaryDto[];
  pagination: PaginationMeta;
  loadingList: boolean;
  listError: string | null;
  nowMs: number;
}

export async function fetchOperatorQueueResult(
  shopId: string,
  filter: OperatorQueueFilterState,
  signal: AbortSignal,
): Promise<
  | { kind: 'ok'; data: OperatorOrderListResponse }
  | { kind: 'aborted' }
  | { kind: 'error'; message: string | null }
> {
  try {
    const data = await listShopOrders(shopId, toOperatorListQuery(filter), { signal });
    return { kind: 'ok', data };
  } catch (err) {
    if (isRequestAbortedError(err) || signal.aborted) return { kind: 'aborted' };
    return {
      kind: 'error',
      message: resolveAuthOrUiError(
        err,
        toOperatorErrorMessage(err, 'Unable to load print requests.'),
      ),
    };
  }
}

export function resolveOrderStatusOutcome(
  queue: QueueSliceState,
  filter: OperatorQueueFilterState,
  updated: OperatorOrderSummaryDto,
): { items: OperatorOrderSummaryDto[]; total: number } {
  return reconcileQueueOrderUpdate(
    queue.orders,
    queue.pagination.total,
    filter,
    updated,
    queue.nowMs,
  );
}

export function resolveSseQueueOutcome(
  queue: QueueSliceState,
  filter: OperatorQueueFilterState,
  event: OperatorOrderSseEvent,
): { items: OperatorOrderSummaryDto[]; total: number; banner: OperatorBanner | null } {
  const next = applySseEventToQueue(
    queue.orders,
    queue.pagination.total,
    filter,
    event,
    queue.nowMs,
  );
  const banner: OperatorBanner | null =
    next.newOrderReceived && event.type === 'order.created'
      ? { tone: 'info', message: `New print request received: ${event.order.orderNumber}` }
      : null;
  return { items: next.items, total: next.total, banner };
}

export function createInitialQueueSlice(initialPagination: PaginationMeta): QueueSliceState {
  return {
    orders: [],
    pagination: initialPagination,
    loadingList: true,
    listError: null,
    nowMs: Date.now(),
  };
}

export function patchQueueSlice(
  prev: QueueSliceState,
  orders: OperatorOrderSummaryDto[],
  total: number,
): QueueSliceState {
  const pagination =
    total === prev.pagination.total ? prev.pagination : { ...prev.pagination, total };
  return { ...prev, orders, pagination };
}

export function resolveQueueLoadedSlice(res: OperatorOrderListResponse): QueueSliceState {
  return {
    orders: res.items,
    pagination: res.pagination,
    loadingList: false,
    listError: null,
    nowMs: Date.now(),
  };
}

export function resolveQueueErrorSlice(
  prev: QueueSliceState,
  errorMessage: string | null,
): QueueSliceState {
  return { ...prev, loadingList: false, listError: errorMessage ?? prev.listError };
}
