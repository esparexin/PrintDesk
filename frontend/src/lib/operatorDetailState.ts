import {
  resolveOrderFileCapabilities,
  type AuthSessionResponse,
  type DownloadAuthorizationActor,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
  type OperatorOrderSseEvent,
  type OperatorOrderSummaryDto,
} from '@printdesk/contracts';
import {
  buildOperatorOrderFileDownloadUrl,
  buildOperatorOrderFileStreamUrl,
} from './api/operatorOrders';
import {
  applySseEventToDetail,
  isFileEligibleForSelection,
  isOrderExpired,
  shouldRetainSelectedOrder,
} from './operatorOrderState';

export function getEligibleOrderFileIds(
  order: OperatorOrderDetailDto,
  nowMs: number = Date.now(),
): string[] {
  const expired = isOrderExpired(order.expiresAt, nowMs);
  return order.files.filter((f) => isFileEligibleForSelection(f, expired)).map((f) => f.id);
}

function retainEligibleFileIds(
  order: OperatorOrderDetailDto,
  selectedFileIds: readonly string[],
  nowMs: number,
): string[] {
  const eligible = new Set(getEligibleOrderFileIds(order, nowMs));
  return selectedFileIds.filter((id) => eligible.has(id));
}

export function resolveNextSelectedOrderId(
  items: readonly OperatorOrderSummaryDto[],
  currentSelectedOrderId: string | null,
  isDesktopViewport: boolean,
): string | null {
  if (shouldRetainSelectedOrder(items, currentSelectedOrderId)) return currentSelectedOrderId;
  return isDesktopViewport && items.length > 0 ? (items[0]?.id ?? null) : null;
}

export function syncDetailSelectionWithQueue(
  detail: {
    selectedOrderId: string | null;
    clearSelection: () => void;
    selectOrder: (orderId: string) => Promise<void>;
  } | null,
  items: readonly OperatorOrderSummaryDto[],
  isDesktopViewport: boolean,
): void {
  if (!detail) return;
  const nextId = resolveNextSelectedOrderId(items, detail.selectedOrderId, isDesktopViewport);
  if (nextId === null) {
    if (detail.selectedOrderId) detail.clearSelection();
  } else if (nextId !== detail.selectedOrderId) {
    void detail.selectOrder(nextId);
  }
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
  const sameOrder = prev.shopId === shopId && prev.order?.id === orderId;
  return {
    shopId,
    orderId,
    order: sameOrder ? prev.order : null,
    selectedFileIds: sameOrder ? prev.selectedFileIds : [],
    loading: true,
    mutating: false,
    error: null,
  };
}

export function applyDetailUpdatedSummary(
  prev: ScopedDetailState,
  updated: OperatorOrderSummaryDto,
  nowMs: number = Date.now(),
): ScopedDetailState {
  if (!prev.order || prev.order.id !== updated.id) return prev;
  const order = { ...prev.order, ...updated };
  return {
    ...prev,
    order,
    selectedFileIds: retainEligibleFileIds(order, prev.selectedFileIds, nowMs),
  };
}

export function resolveDetailLoadedState(
  prev: ScopedDetailState,
  order: OperatorOrderDetailDto,
  nowMs: number = Date.now(),
): ScopedDetailState {
  const sameLoadedOrder = prev.shopId === order.shopId && prev.order?.id === order.id;
  const selectedFileIds = sameLoadedOrder
    ? retainEligibleFileIds(order, prev.selectedFileIds, nowMs)
    : getEligibleOrderFileIds(order, nowMs);
  return { ...prev, order, selectedFileIds, loading: false, error: null };
}

export function reconcileDetailSseUpdate(
  prev: ScopedDetailState,
  event: OperatorOrderSseEvent,
  nowMs: number = Date.now(),
): ScopedDetailState {
  const nextOrder = applySseEventToDetail(prev.order, event);
  if (!nextOrder || nextOrder === prev.order) return prev;
  return {
    ...prev,
    order: nextOrder,
    selectedFileIds: retainEligibleFileIds(nextOrder, prev.selectedFileIds, nowMs),
  };
}

export function resolveDetailErrorState(
  prev: ScopedDetailState,
  errorMessage: string | null,
): ScopedDetailState {
  return { ...prev, loading: false, error: errorMessage ?? prev.error };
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

export interface WorkspaceScrollSnapshot {
  windowY: number;
  detailTop: number;
}

export function captureWorkspaceScroll(detailEl: HTMLElement | null): WorkspaceScrollSnapshot {
  return {
    windowY: typeof window !== 'undefined' ? window.scrollY : 0,
    detailTop: detailEl?.scrollTop ?? 0,
  };
}

export function restoreWorkspaceScroll(
  detailEl: HTMLElement | null,
  snap: WorkspaceScrollSnapshot | null,
): void {
  if (!snap) return;
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: snap.windowY, behavior: 'instant' });
  }
  if (detailEl) detailEl.scrollTop = snap.detailTop;
}

export function resolveLivePreviewFile(
  order: OperatorOrderDetailDto | null,
  preview: { orderId: string; fileId: string } | null,
): OperatorOrderFileDto | null {
  if (!order || !preview || preview.orderId !== order.id) return null;
  return order.files.find((f) => f.id === preview.fileId) ?? null;
}

export function resolveEditorInitialFiles(
  order: OperatorOrderDetailDto | null,
  selectedFileIds: readonly string[],
  singleFiles: readonly OperatorOrderFileDto[] | null,
  actor: DownloadAuthorizationActor | undefined,
  nowMs: number,
): OperatorOrderFileDto[] {
  if (!order) return [];
  const source = singleFiles ?? order.files.filter((f) => selectedFileIds.includes(f.id));
  return source.filter(
    (file) => resolveOrderFileCapabilities({ order, file, actor, nowMs }).canEdit,
  );
}

export function resolveOrderEditSummary(
  order: OperatorOrderDetailDto,
  selectedFileIds: readonly string[],
  actor: DownloadAuthorizationActor | undefined,
  nowMs: number,
) {
  const expired =
    isOrderExpired(order.expiresAt, nowMs) || order.storageCleanupStatus === 'VERIFIED';
  const editableFiles = order.files.filter(
    (file) => resolveOrderFileCapabilities({ order, file, actor, nowMs }).canEdit,
  );
  return {
    expired,
    hasEditableImages: editableFiles.length > 0,
    editableSelectedCount: editableFiles.filter((f) => selectedFileIds.includes(f.id)).length,
  };
}
