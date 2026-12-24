import type { InitUploadGrantDto } from '@printdesk/contracts';
import { ApiClientError } from '../apiClient';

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

const DEFAULT_UPLOAD_STALL_TIMEOUT_MS = 45_000;

/**
 * Uploads one file directly to a server-signed URL with progress-aware stall timeout and cancellation.
 */
export function uploadGrantBlob({
  grant,
  file,
  signal,
  timeoutMs = DEFAULT_UPLOAD_STALL_TIMEOUT_MS,
  onProgress,
}: GenericPresignedUploadRequest): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new ApiClientError(0, 'ABORTED', 'Upload cancelled.'));
  }

  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    const stallWindowMs = Math.max(1000, timeoutMs);
    let stallTimer: ReturnType<typeof setTimeout> | null = null;

    const clearStallTimer = () => {
      if (stallTimer !== null) {
        globalThis.clearTimeout(stallTimer);
        stallTimer = null;
      }
    };

    const finishError = (error: ApiClientError) => {
      if (settled) return;
      settled = true;
      clearStallTimer();
      signal?.removeEventListener('abort', onAbort);
      reject(error);
    };

    const resetStallTimer = () => {
      clearStallTimer();
      stallTimer = globalThis.setTimeout(() => {
        xhr.abort();
        finishError(new ApiClientError(0, 'TIMEOUT', 'File upload timed out. Please retry.'));
      }, stallWindowMs);
    };

    const onAbort = () => {
      xhr.abort();
      finishError(new ApiClientError(0, 'ABORTED', 'Upload cancelled.'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    xhr.open('PUT', grant.uploadUrl, true);
    resetStallTimer();

    for (const [headerName, headerValue] of Object.entries(grant.requiredHeaders)) {
      xhr.setRequestHeader(headerName, headerValue);
    }

    xhr.upload.onprogress = (event) => {
      resetStallTimer();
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
        clearStallTimer();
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
