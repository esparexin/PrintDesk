import {
  CreateOrderResponseSchema,
  InitUploadSessionResponseSchema,
  ORDER_ROUTES,
  PublicOrderTrackingDtoSchema,
  type CreateOrderInput,
  type CreateOrderResponse,
  type InitUploadGrantDto,
  type InitUploadSessionInput,
  type InitUploadSessionResponse,
  type PublicOrderTrackingDto,
  type UpdateOrderDownloadConsentInput,
} from '@printdesk/contracts';
import { ApiClientError, apiRequest, interpolateRoutePath } from '../apiClient';

export interface UploadTransferProgress {
  loadedBytes: number;
  totalBytes: number;
  lengthComputable: boolean;
}

export interface GenericPresignedUploadRequest {
  grant: Pick<InitUploadGrantDto, 'uploadUrl' | 'requiredHeaders'>;
  file: Blob;
  signal?: AbortSignal | undefined;
  timeoutMs?: number | undefined;
  onProgress?: ((progress: UploadTransferProgress | number) => void) | undefined;
}

export interface PresignedUploadRequest extends GenericPresignedUploadRequest {
  grant: InitUploadGrantDto;
}

export type PresignedUploadTransport = (request: PresignedUploadRequest) => Promise<void>;

const DEFAULT_UPLOAD_TIMEOUT_MS = 60_000;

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

/**
 * Uploads one file directly to a server-signed URL with accurate byte progress and cancellation.
 */
export function uploadGrantBlob({
  grant,
  file,
  signal,
  timeoutMs = DEFAULT_UPLOAD_TIMEOUT_MS,
  onProgress,
}: GenericPresignedUploadRequest): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new ApiClientError(0, 'ABORTED', 'Upload cancelled.'));
  }

  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const finishError = (error: ApiClientError) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      reject(error);
    };

    const onAbort = () => {
      xhr.abort();
      finishError(new ApiClientError(0, 'ABORTED', 'Upload cancelled.'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    xhr.open('PUT', grant.uploadUrl, true);
    xhr.timeout = Math.max(1000, timeoutMs);

    for (const [headerName, headerValue] of Object.entries(grant.requiredHeaders)) {
      xhr.setRequestHeader(headerName, headerValue);
    }

    xhr.upload.onprogress = (event) => {
      onProgress?.({
        loadedBytes: Math.max(0, event.loaded),
        totalBytes: event.total > 0 ? event.total : file.size,
        lengthComputable: event.lengthComputable && event.total > 0,
      });
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        if (settled) return;
        settled = true;
        signal?.removeEventListener('abort', onAbort);
        onProgress?.({ loadedBytes: file.size, totalBytes: file.size, lengthComputable: true });
        resolve();
        return;
      }
      if (xhr.status === 403 || xhr.status === 410) {
        finishError(
          new ApiClientError(
            xhr.status,
            'EXPIRED',
            'Upload link expired. Retry to request a fresh upload link.',
          ),
        );
        return;
      }
      if (xhr.status === 409 || xhr.status === 412) {
        finishError(
          new ApiClientError(
            xhr.status,
            'CONFLICT',
            'Upload conflicted with an existing file. Retry to request a fresh link.',
          ),
        );
        return;
      }
      finishError(
        new ApiClientError(
          xhr.status || 503,
          'SERVICE_UNAVAILABLE',
          'File upload could not be completed. Please retry this file.',
        ),
      );
    };

    xhr.ontimeout = () => {
      finishError(new ApiClientError(0, 'TIMEOUT', 'File upload timed out. Please retry.'));
    };

    xhr.onerror = () => {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      finishError(
        offline
          ? new ApiClientError(
              0,
              'OFFLINE',
              'Connection lost while uploading. Reconnect and retry.',
            )
          : new ApiClientError(
              0,
              'NETWORK_ERROR',
              'Network error while uploading file. Please retry.',
            ),
      );
    };

    xhr.send(file);
  });
}

export const uploadFileToPresignedUrl: PresignedUploadTransport = (request) =>
  uploadGrantBlob(request);
