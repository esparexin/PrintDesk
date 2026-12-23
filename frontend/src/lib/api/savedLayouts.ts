import {
  LAYOUT_ROUTES,
  SavedLayoutDetailDtoSchema,
  SavedLayoutListResponseSchema,
  SavedLayoutSummaryDtoSchema,
  type CreateSavedLayoutInput,
  type SavedLayoutDetailDto,
  type SavedLayoutListResponse,
  type SavedLayoutSummaryDto,
  type UpdateSavedLayoutInput,
  type UpdateSavedLayoutStatusInput,
} from '@printdesk/contracts';
import { apiRequest, interpolateRoutePath } from '../apiClient';

export function listOrderSavedLayouts(
  shopId: string,
  orderId: string,
  signal?: AbortSignal,
): Promise<SavedLayoutListResponse> {
  return apiRequest<SavedLayoutListResponse>(
    interpolateRoutePath(LAYOUT_ROUTES.listLayouts, { shopId, orderId }),
    {
      responseSchema: SavedLayoutListResponseSchema,
      signal,
      dedupeContext: `shop:${shopId}:order:${orderId}`,
    },
  );
}

export function getOrderSavedLayout(
  shopId: string,
  orderId: string,
  layoutId: string,
  signal?: AbortSignal,
): Promise<SavedLayoutDetailDto> {
  return apiRequest<SavedLayoutDetailDto>(
    interpolateRoutePath(LAYOUT_ROUTES.getLayout, { shopId, orderId, layoutId }),
    { responseSchema: SavedLayoutDetailDtoSchema, signal, dedupe: false },
  );
}

export function createOrderSavedLayout(
  shopId: string,
  orderId: string,
  input: CreateSavedLayoutInput,
): Promise<SavedLayoutDetailDto> {
  return apiRequest<SavedLayoutDetailDto>(
    interpolateRoutePath(LAYOUT_ROUTES.createLayout, { shopId, orderId }),
    { method: 'POST', body: input, responseSchema: SavedLayoutDetailDtoSchema },
  );
}

export function updateOrderSavedLayout(
  shopId: string,
  orderId: string,
  layoutId: string,
  input: UpdateSavedLayoutInput,
): Promise<SavedLayoutDetailDto> {
  return apiRequest<SavedLayoutDetailDto>(
    interpolateRoutePath(LAYOUT_ROUTES.updateLayout, { shopId, orderId, layoutId }),
    { method: 'PATCH', body: input, responseSchema: SavedLayoutDetailDtoSchema },
  );
}

export function updateOrderSavedLayoutStatus(
  shopId: string,
  orderId: string,
  layoutId: string,
  input: UpdateSavedLayoutStatusInput,
): Promise<SavedLayoutSummaryDto> {
  return apiRequest<SavedLayoutSummaryDto>(
    interpolateRoutePath(LAYOUT_ROUTES.updateLayoutStatus, { shopId, orderId, layoutId }),
    { method: 'PATCH', body: input, responseSchema: SavedLayoutSummaryDtoSchema },
  );
}

export async function deleteOrderSavedLayout(
  shopId: string,
  orderId: string,
  layoutId: string,
): Promise<void> {
  await apiRequest<unknown>(
    interpolateRoutePath(LAYOUT_ROUTES.deleteLayout, { shopId, orderId, layoutId }),
    { method: 'DELETE' },
  );
}
