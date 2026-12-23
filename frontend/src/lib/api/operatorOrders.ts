import {
  ORDER_ROUTES,
  OperatorOrderDetailDtoSchema,
  OperatorOrderListResponseSchema,
  OperatorOrderSummaryDtoSchema,
  type OperatorOrderDetailDto,
  type OperatorOrderListQuery,
  type OperatorOrderListResponse,
  type OperatorOrderSummaryDto,
  type OrderStatus,
} from '@printdesk/contracts';
import { apiFetchBlob, apiRequest, buildApiUrl, interpolateRoutePath } from '../apiClient';

/** Fetches a paginated, filterable shop print request queue scoped to one active shop. */
export function listShopOrders(
  shopId: string,
  query: OperatorOrderListQuery,
  options?: { signal?: AbortSignal | undefined },
): Promise<OperatorOrderListResponse> {
  const params = new URLSearchParams();
  params.set('page', String(query.page));
  params.set('limit', String(query.limit));
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.status) params.set('status', query.status);
  if (query.expired) params.set('expired', query.expired);

  const path = `${interpolateRoutePath(ORDER_ROUTES.listOrders, { shopId })}?${params.toString()}`;
  return apiRequest<OperatorOrderListResponse>(path, {
    responseSchema: OperatorOrderListResponseSchema,
    signal: options?.signal,
    dedupeContext: `shop:${shopId}`,
  });
}

/** Fetches full request details and file list for one shop-scoped order (uncached). */
export function getShopOrderDetail(
  shopId: string,
  orderId: string,
  options?: { signal?: AbortSignal | undefined },
): Promise<OperatorOrderDetailDto> {
  const path = interpolateRoutePath(ORDER_ROUTES.orderDetail, { shopId, orderId });
  return apiRequest<OperatorOrderDetailDto>(path, {
    responseSchema: OperatorOrderDetailDtoSchema,
    signal: options?.signal,
    dedupe: false,
  });
}

/** Applies a validated pickup status transition through the operator endpoint. */
export function updateShopOrderStatus(
  shopId: string,
  orderId: string,
  status: OrderStatus,
  options?: { signal?: AbortSignal | undefined },
): Promise<OperatorOrderSummaryDto> {
  const path = interpolateRoutePath(ORDER_ROUTES.updateOrderStatus, { shopId, orderId });
  return apiRequest<OperatorOrderSummaryDto>(path, {
    method: 'PATCH',
    body: { status },
    responseSchema: OperatorOrderSummaryDtoSchema,
    signal: options?.signal,
  });
}

/** Builds the authenticated shop-scoped SSE URL without hardcoding origin strings. */
export function buildOperatorOrderEventsUrl(shopId: string): string {
  return buildApiUrl(interpolateRoutePath(ORDER_ROUTES.orderEventsSse, { shopId }));
}

/** Builds the authenticated backend file stream URL for clean, unexpired files only. */
export function buildOperatorOrderFileStreamUrl(
  shopId: string,
  orderId: string,
  fileId: string,
): string {
  return buildApiUrl(
    interpolateRoutePath(ORDER_ROUTES.orderFileStream, { shopId, orderId, fileId }),
  );
}

/** Builds the authenticated shop-scoped original file download URL (authorized backend enforcement). */
export function buildOperatorOrderFileDownloadUrl(
  shopId: string,
  orderId: string,
  fileId: string,
): string {
  return buildApiUrl(
    interpolateRoutePath(ORDER_ROUTES.orderFileDownload, { shopId, orderId, fileId }),
  );
}

/** Downloads an authorized order file stream into a short-lived in-memory Blob (no persistent cache). */
export function fetchShopOrderFileBlob(
  shopId: string,
  orderId: string,
  fileId: string,
  options?: { signal?: AbortSignal | undefined },
): Promise<{ blob: Blob; contentType: string }> {
  const path = interpolateRoutePath(ORDER_ROUTES.orderFileStream, { shopId, orderId, fileId });
  return apiFetchBlob(path, { signal: options?.signal });
}
