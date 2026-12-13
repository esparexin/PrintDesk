import {
  isOrderFileDownloadAuthorized,
  type AuthSessionResponse,
  type DownloadAuthorizationActor,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
  type OperatorOrderListResponse,
  type OperatorOrderSseEvent,
  type OperatorOrderSummaryDto,
  type PaginationMeta,
} from '@printdesk/contracts';
import {
  buildOperatorOrderFileDownloadUrl,
  buildOperatorOrderFileStreamUrl,
  listShopOrders,
} from './api/operatorOrders';
import { isRequestAbortedError } from './apiClient';
import {
  applySseEventToQueue,
  reconcileQueueOrderUpdate,
  shouldRetainSelectedOrder,
  toOperatorErrorMessage,
  toOperatorListQuery,
  type OperatorQueueFilterState,
} from './operatorOrderState';
import { resolveAuthOrUiError } from './sessionStore';

export function clearStaleOrderSelection(
  detail: { selectedOrderId: string | null; clearSelection: () => void } | null,
  items: readonly OperatorOrderSummaryDto[],
): void {
  if (detail?.selectedOrderId && !shouldRetainSelectedOrder(items, detail.selectedOrderId)) {
    detail.clearSelection();
  }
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

export interface OperatorBanner {
  tone: 'success' | 'error' | 'info';
  message: string;
}

export function resolveOrderStatusOutcome(
  queue: QueueSliceState,
  filter: OperatorQueueFilterState,
  updated: OperatorOrderSummaryDto,
): { items: OperatorOrderSummaryDto[]; total: number } {
  return reconcileQueueOrderUpdate(queue.orders, queue.pagination.total, filter, updated);
}

export function resolveSseQueueOutcome(
  queue: QueueSliceState,
  filter: OperatorQueueFilterState,
  event: OperatorOrderSseEvent,
): { items: OperatorOrderSummaryDto[]; total: number; banner: OperatorBanner | null } {
  const next = applySseEventToQueue(queue.orders, queue.pagination.total, filter, event);
  const banner: OperatorBanner | null =
    next.newOrderReceived && event.type === 'order.created'
      ? { tone: 'info', message: `New print request received: ${event.order.orderNumber}` }
      : null;
  return { items: next.items, total: next.total, banner };
}

export interface QueueSliceState {
  orders: OperatorOrderSummaryDto[];
  pagination: PaginationMeta;
  loadingList: boolean;
  listError: string | null;
  nowMs: number;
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

export interface ScopedDetailState {
  shopId: string;
  orderId: string | null;
  order: OperatorOrderDetailDto | null;
  selectedFileIds: string[];
  loading: boolean;
  mutating: boolean;
  error: string | null;
}

export function createInitialDetailState(shopId: string): ScopedDetailState {
  return {
    shopId,
    orderId: null,
    order: null,
    selectedFileIds: [],
    loading: false,
    mutating: false,
    error: null,
  };
}

export function beginDetailSelection(
  prev: ScopedDetailState,
  shopId: string,
  orderId: string,
): ScopedDetailState {
  return {
    shopId,
    orderId,
    order: prev.shopId === shopId && prev.order?.id === orderId ? prev.order : null,
    selectedFileIds: [],
    loading: true,
    mutating: false,
    error: null,
  };
}

export function applyDetailUpdatedSummary(
  prev: ScopedDetailState,
  updated: OperatorOrderSummaryDto,
): ScopedDetailState {
  if (!prev.order || prev.order.id !== updated.id) return prev;
  return { ...prev, order: { ...prev.order, ...updated } };
}

export function resolveDetailLoadedState(
  prev: ScopedDetailState,
  order: OperatorOrderDetailDto,
): ScopedDetailState {
  return { ...prev, order, loading: false, error: null };
}

export function resolveDetailErrorState(
  prev: ScopedDetailState,
  errorMessage: string | null,
): ScopedDetailState {
  return { ...prev, loading: false, error: errorMessage ?? prev.error };
}

/**
 * Evaluates frontend Download button visibility via the canonical shared download authorization policy.
 */
export function isFileEligibleForDownload(
  order: Pick<OperatorOrderDetailDto, 'downloadAuthorized' | 'expiresAt' | 'storageCleanupStatus'>,
  file: Pick<OperatorOrderFileDto, 'scanStatus'>,
  actor: DownloadAuthorizationActor,
  nowMs: number,
): boolean {
  return isOrderFileDownloadAuthorized({ order, file, actor, nowMs });
}

/** Derives the active shop membership actor context from the single frontend session snapshot. */
export function resolveShopDownloadActor(
  session: AuthSessionResponse | null | undefined,
  shopId: string,
): DownloadAuthorizationActor {
  const membership = session?.authenticated
    ? session.memberships.find((item) => item.shopId === shopId)
    : undefined;
  return {
    isActiveUser: Boolean(session?.authenticated && session.user),
    hasActiveMembership: Boolean(membership),
    role: membership?.role ?? null,
  };
}

export function createOrderFileAccessors(
  shopId: string,
  orderId: string | null | undefined,
  session: AuthSessionResponse | null | undefined,
) {
  return {
    getFileStreamUrl: (fid: string) =>
      orderId ? buildOperatorOrderFileStreamUrl(shopId, orderId, fid) : '',
    getFileDownloadUrl: (fid: string) =>
      orderId ? buildOperatorOrderFileDownloadUrl(shopId, orderId, fid) : '',
    downloadActor: resolveShopDownloadActor(session, shopId),
  };
}
