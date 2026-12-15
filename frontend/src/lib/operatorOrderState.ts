import {
  DEFAULT_OPERATOR_ORDER_QUEUE_FILTER,
  getNextOrderStatusTransitions,
  isAssetReadyForAccess,
  matchesOperatorOrderQueueFilter,
  toOperatorOrderListQuery,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
  type OperatorOrderQueueFilter,
  type OperatorOrderSseEvent,
  type OperatorOrderSummaryDto,
  type OrderStatus,
} from '@printdesk/contracts';
import { classifyApiErrorKind, toUiErrorMessage, type UiErrorKind } from './apiClient';
import { FILE_SCAN_LABELS } from './orderFormatting';

export type OrderStatusFilterValue = OperatorOrderQueueFilter;
export type SseConnectionState =
  'connecting' | 'live' | 'reconnecting' | 'disconnected' | 'offline';

export interface OperatorQueueFilterState {
  page: number;
  limit: number;
  q: string;
  status: OrderStatusFilterValue;
}

export const INITIAL_OPERATOR_FILTER: OperatorQueueFilterState = {
  page: 1,
  limit: 20,
  q: '',
  status: DEFAULT_OPERATOR_ORDER_QUEUE_FILTER,
};
export const INITIAL_OPERATOR_PAGINATION = { page: 1, limit: 20, total: 0, totalPages: 0 };

export const OPERATOR_STATUS_FILTERS: ReadonlyArray<{
  value: OrderStatusFilterValue;
  label: string;
}> = [
  { value: 'RECEIVED', label: 'Received' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'READY_FOR_PICKUP', label: 'Ready' },
  { value: 'COLLECTED', label: 'Collected' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'ALL', label: 'All' },
];

export const TRANSITION_ACTION_LABELS: Record<OrderStatus, string> = {
  RECEIVED: 'Received',
  IN_PROGRESS: 'Start Preparing',
  READY_FOR_PICKUP: 'Mark Ready for Pickup',
  COLLECTED: 'Mark Collected',
};

export const STREAM_STATUS_TEXT: Record<SseConnectionState, string> = {
  connecting: 'Connecting live feed…',
  live: 'Live updates active',
  reconnecting: 'Reconnecting live feed…',
  disconnected: 'Live feed paused — tap Refresh to sync',
  offline: 'Offline — waiting for connection',
};

export function isOrderExpired(expiresAtIso: string, nowMs: number): boolean {
  const targetMs = Date.parse(expiresAtIso);
  return Number.isNaN(targetMs) || targetMs <= nowMs;
}

export function isFileEligibleForSelection(
  file: OperatorOrderFileDto,
  orderExpired: boolean,
): boolean {
  return !orderExpired && isAssetReadyForAccess(file.scanStatus);
}

export function describeOperatorFileState(
  file: OperatorOrderFileDto,
  orderExpired: boolean,
): string {
  if (orderExpired) return 'Expired — deleted or locked';
  if (file.scanStatus === 'CLEAN') return 'Clean · ready';
  if (file.scanStatus === 'VALIDATED') return 'Validated · ready';
  if (file.scanStatus === 'PENDING_SCAN') return 'Pending scan';
  return FILE_SCAN_LABELS[file.scanStatus];
}

export function getOperatorFileScanTone(file: OperatorOrderFileDto, orderExpired: boolean): string {
  if (isFileEligibleForSelection(file, orderExpired)) return 'text-[var(--color-success)]';
  if (file.scanStatus === 'INFECTED' || file.scanStatus === 'FAILED' || orderExpired) {
    return 'text-[var(--color-danger)]';
  }
  return '';
}

export function getContextualStatusActions(
  status: OrderStatus,
): Array<{ toStatus: OrderStatus; label: string; isPrimary: boolean }> {
  return getNextOrderStatusTransitions(status).map((toStatus, idx) => ({
    toStatus,
    label: TRANSITION_ACTION_LABELS[toStatus],
    isPrimary: idx === 0,
  }));
}

/** Reconciles an updated order against active filters, preserving valid items and total counts. */
export function reconcileQueueOrderUpdate(
  current: readonly OperatorOrderSummaryDto[],
  totalCount: number,
  filter: OperatorQueueFilterState,
  incoming: OperatorOrderSummaryDto,
  nowMs: number = Date.now(),
): { items: OperatorOrderSummaryDto[]; total: number } {
  const exists = current.some((item) => item.id === incoming.id);
  const matches = matchesOperatorOrderQueueFilter(incoming, filter.status, filter.q, nowMs);
  if (exists && !matches) {
    return {
      items: current.filter((item) => item.id !== incoming.id),
      total: Math.max(0, totalCount - 1),
    };
  }
  if (!exists) {
    if (!matches || filter.page !== 1) return { items: [...current], total: totalCount };
    return {
      items: [incoming, ...current].slice(0, filter.limit),
      total: totalCount + 1,
    };
  }
  return {
    items: current.map((item) => (item.id === incoming.id ? incoming : item)),
    total: totalCount,
  };
}

/** Returns true only when selectedOrderId exists in the current queue items. */
export function shouldRetainSelectedOrder(
  items: readonly OperatorOrderSummaryDto[],
  selectedOrderId: string | null,
): boolean {
  return selectedOrderId !== null && items.some((item) => item.id === selectedOrderId);
}

export function applySseEventToQueue(
  current: readonly OperatorOrderSummaryDto[],
  totalCount: number,
  filter: OperatorQueueFilterState,
  event: OperatorOrderSseEvent,
  nowMs: number = Date.now(),
): { items: OperatorOrderSummaryDto[]; total: number; newOrderReceived: boolean } {
  if (event.type === 'connected' || event.type === 'order.file_updated') {
    return { items: [...current], total: totalCount, newOrderReceived: false };
  }
  const incoming = event.order;
  const exists = current.some((item) => item.id === incoming.id);
  if (event.type === 'order.created') {
    if (exists) {
      return {
        items: current.map((item) => (item.id === incoming.id ? incoming : item)),
        total: totalCount,
        newOrderReceived: false,
      };
    }
    if (!matchesOperatorOrderQueueFilter(incoming, filter.status, filter.q, nowMs)) {
      return { items: [...current], total: totalCount, newOrderReceived: false };
    }
    const nextTotal = totalCount + 1;
    if (filter.page !== 1) {
      return { items: [...current], total: nextTotal, newOrderReceived: true };
    }
    return {
      items: [incoming, ...current].slice(0, filter.limit),
      total: nextTotal,
      newOrderReceived: true,
    };
  }
  return {
    ...reconcileQueueOrderUpdate(current, totalCount, filter, incoming, nowMs),
    newOrderReceived: false,
  };
}

/**
 * Updates open request detail immediately from SSE order or file-scan events.
 */
export function applySseEventToDetail(
  detail: OperatorOrderDetailDto | null,
  event: OperatorOrderSseEvent,
): OperatorOrderDetailDto | null {
  if (!detail) return null;
  if (event.type === 'order.updated' && event.order.id === detail.id) {
    return { ...detail, ...event.order };
  }
  if (event.type === 'order.file_updated' && event.orderId === detail.id) {
    return {
      ...detail,
      files: detail.files.map((file) => (file.id === event.file.id ? event.file : file)),
    };
  }
  return detail;
}

const OPERATOR_ERROR_MESSAGES: Partial<Record<UiErrorKind, string>> = {
  offline: 'You are offline. Reconnect and tap Try Again.',
  timeout: 'Request timed out. If the server was waking up, tap Try Again.',
  network: 'Unable to reach PrintDesk service. Check your connection and retry.',
  expired: 'Requested files have expired and can no longer be accessed.',
  rate_limited: 'Too many requests right now. Wait a moment and tap Try Again.',
  service_unavailable: 'PrintDesk service is temporarily unavailable. Try again shortly.',
};

export function toOperatorListQuery(filter: OperatorQueueFilterState) {
  return toOperatorOrderListQuery({
    page: filter.page,
    limit: filter.limit,
    q: filter.q,
    queueFilter: filter.status,
  });
}

export function toOperatorErrorMessage(error: unknown, fallback: string): string {
  const kind = classifyApiErrorKind(error);
  return OPERATOR_ERROR_MESSAGES[kind] ?? toUiErrorMessage(error, fallback);
}

export function toggleSingleFileSelection(
  selectedIds: readonly string[],
  fileId: string,
): string[] {
  return selectedIds.includes(fileId)
    ? selectedIds.filter((id) => id !== fileId)
    : [...selectedIds, fileId];
}

export function toggleAllCleanFileSelection(
  order: OperatorOrderDetailDto | null,
  selectedIds: readonly string[],
  nowMs: number,
): string[] {
  if (!order) return [...selectedIds];
  const expired = isOrderExpired(order.expiresAt, nowMs);
  const eligible = order.files
    .filter((f) => isFileEligibleForSelection(f, expired))
    .map((f) => f.id);
  return selectedIds.length === eligible.length ? [] : eligible;
}
