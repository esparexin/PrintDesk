import {
  CreateOrderResponseSchema,
  InitUploadSessionResponseSchema,
  ORDER_ROUTES,
  PublicOrderTrackingDtoSchema,
  type CreateOrderInput,
  type CreateOrderResponse,
  type InitUploadSessionInput,
  type InitUploadSessionResponse,
  type PublicOrderTrackingDto,
  type UpdateOrderDownloadConsentInput,
} from '@printdesk/contracts';
import { apiRequest, interpolateRoutePath } from '../apiClient';

export {
  uploadFileToPresignedUrl,
  uploadGrantBlob,
  type PresignedUploadTransport,
  type UploadTransferProgress,
} from './presignedUpload';

const CREATE_ORDER_TIMEOUT_MS = 45_000;

/**
 * Initiates a temporary upload session and returns presigned S3 upload grants.
 */
export function initCustomerUploadSession(
  shopSlug: string,
  input: InitUploadSessionInput,
  options?: { signal?: AbortSignal },
): Promise<InitUploadSessionResponse> {
  return apiRequest<InitUploadSessionResponse>(
    interpolateRoutePath(ORDER_ROUTES.initUpload, { shopSlug }),
    {
      method: 'POST',
      body: input,
      responseSchema: InitUploadSessionResponseSchema,
      signal: options?.signal,
    },
  );
}

/**
 * Finalizes staging verification and automatically creates the customer's print request.
 */
export function createCustomerOrder(
  shopSlug: string,
  input: CreateOrderInput,
  options?: { signal?: AbortSignal },
): Promise<CreateOrderResponse> {
  return apiRequest<CreateOrderResponse>(
    interpolateRoutePath(ORDER_ROUTES.createOrder, { shopSlug }),
    {
      method: 'POST',
      body: input,
      responseSchema: CreateOrderResponseSchema,
      signal: options?.signal,
      timeoutMs: CREATE_ORDER_TIMEOUT_MS,
    },
  );
}

/**
 * Updates customer download consent on a tracking order using the centralized contract.
 */
export function updateOrderDownloadConsent(
  trackingToken: string,
  input: UpdateOrderDownloadConsentInput,
  options?: { signal?: AbortSignal },
): Promise<PublicOrderTrackingDto> {
  return apiRequest<PublicOrderTrackingDto>(
    interpolateRoutePath(ORDER_ROUTES.updateTrackingDownloadConsent, { trackingToken }),
    {
      method: 'PATCH',
      body: input,
      responseSchema: PublicOrderTrackingDtoSchema,
      signal: options?.signal,
    },
  );
}

/**
 * Fetches private order tracking details without client deduplication or caching of tokens.
 */
export function getTrackedOrder(
  trackingToken: string,
  options?: { signal?: AbortSignal; retryAttempts?: number },
): Promise<PublicOrderTrackingDto> {
  return apiRequest<PublicOrderTrackingDto>(
    interpolateRoutePath(ORDER_ROUTES.trackOrder, { trackingToken }),
    {
      responseSchema: PublicOrderTrackingDtoSchema,
      signal: options?.signal,
      dedupe: false,
      retryAttempts: options?.retryAttempts ?? 1,
    },
  );
}

/**
 * Permanently deletes uploaded customer files before expiry and disables download access.
 */
export function deleteTrackedOrderFiles(
  trackingToken: string,
  options?: { signal?: AbortSignal },
): Promise<PublicOrderTrackingDto> {
  return apiRequest<PublicOrderTrackingDto>(
    interpolateRoutePath(ORDER_ROUTES.deleteTrackingOrderFiles, { trackingToken }),
    {
      method: 'DELETE',
      responseSchema: PublicOrderTrackingDtoSchema,
      signal: options?.signal,
    },
  );
}
