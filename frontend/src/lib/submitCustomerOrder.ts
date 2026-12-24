import type { CreateOrderResponse, FileExpiryHours } from '@printdesk/contracts';
import {
  createCustomerOrder,
  initCustomerUploadSession,
  uploadFileToPresignedUrl,
  type PresignedUploadTransport,
} from './api/orders';
import { ApiClientError, isRequestAbortedError } from './apiClient';
import { validateCustomerOrderForm } from './orderFormatting';
import { STOREFRONT_UPLOAD_CONCURRENCY, uploadPendingQueueItems } from './uploadBatchRunner';
import {
  buildCustomerOrderFingerprint,
  createClientRequestKey,
  isReusableUploadSession,
  shouldResetUploadSession,
  toManifestFiles,
  validateQueueItemsMagicHeaders,
  type ActiveUploadSession,
  type UploadQueueItem,
} from './uploadQueueState';
import {
  classifyUploadFailure,
  formatFailureMessage,
  type UploadFailureKind,
} from './uploadUiState';

export { STOREFRONT_UPLOAD_CONCURRENCY };

export interface SubmitCustomerOrderParams {
  shopSlug: string;
  customerName: string;
  printInstructions: string;
  expiryHours: FileExpiryHours;
  downloadAuthorized?: boolean;
  items: readonly UploadQueueItem[];
  activeSession: ActiveUploadSession | null;
  signal: AbortSignal;
  transport?: PresignedUploadTransport | undefined;
  onPhaseChange: (phase: 'validating' | 'initializing' | 'uploading' | 'creating_order') => void;
  onSessionReady: (session: ActiveUploadSession) => void;
  onSessionExpired?: (() => void) | undefined;
  onFileUpdate: (clientFileId: string, patch: Partial<UploadQueueItem>) => void;
}

export type SubmitCustomerOrderResult =
  | { outcome: 'success'; order: CreateOrderResponse }
  | {
      outcome: 'validation_error';
      fieldErrors: Record<string, string>;
      message: string;
      firstErrorField: string;
    }
  | { outcome: 'partial_failure'; message: string; failureKind: UploadFailureKind }
  | { outcome: 'aborted' }
  | { outcome: 'error'; message: string; failureKind: UploadFailureKind };

/** Orchestrates validation, upload session reuse, byte-tracked PUTs, and automatic order commit. */
export async function executeCustomerOrderSubmission(
  params: SubmitCustomerOrderParams,
): Promise<SubmitCustomerOrderResult> {
  const downloadAuthorized = params.downloadAuthorized ?? false;
  const formInput = {
    customerName: params.customerName.trim(),
    printInstructions: params.printInstructions.trim(),
    expiryHours: params.expiryHours,
    downloadAuthorized,
    files: toManifestFiles(params.items),
  };
  params.onPhaseChange('validating');
  const validation = validateCustomerOrderForm({
    ...formInput,
    idempotencyKey: 'validation_placeholder_key',
  });
  if (!validation.success) {
    return {
      outcome: 'validation_error',
      fieldErrors: validation.fieldErrors,
      message: validation.fieldErrors['files'] ?? validation.message,
      firstErrorField: Object.keys(validation.fieldErrors)[0] ?? 'customerName',
    };
  }
  const headerError = await validateQueueItemsMagicHeaders(params.items);
  if (headerError) {
    return {
      outcome: 'validation_error',
      fieldErrors: { files: headerError },
      message: headerError,
      firstErrorField: 'files',
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const err = new ApiClientError(0, 'OFFLINE', 'You are offline.');
    return {
      outcome: 'error',
      failureKind: 'offline',
      message: formatFailureMessage(err, err.message),
    };
  }

  const uploadFn = params.transport ?? uploadFileToPresignedUrl;
  const fingerprint = buildCustomerOrderFingerprint({ ...params, downloadAuthorized });
  let session = isReusableUploadSession(params.activeSession, fingerprint)
    ? params.activeSession
    : null;
  let commitStarted = false;

  try {
    let resettingStaleUploads = false;
    if (!session) {
      resettingStaleUploads = params.items.some((item) => item.status === 'uploaded');
      params.onPhaseChange('initializing');
      const initIdempotencyKey = createClientRequestKey('init');
      const initRes = await initCustomerUploadSession(
        params.shopSlug,
        { ...formInput, idempotencyKey: initIdempotencyKey },
        { signal: params.signal },
      );
      session = {
        uploadSessionId: initRes.uploadSessionId,
        expiresAtMs: Date.parse(initRes.expiresAt),
        manifestFingerprint: fingerprint,
        initIdempotencyKey,
        commitIdempotencyKey: createClientRequestKey('ord'),
        grantsByClientId: Object.fromEntries(initRes.grants.map((g) => [g.clientFileId, g])),
      };
      if (resettingStaleUploads) {
        params.items
          .filter((item) => item.status === 'uploaded')
          .forEach((item) =>
            params.onFileUpdate(item.clientFileId, {
              status: 'ready',
              uploadedBytes: 0,
              progressPercent: 0,
            }),
          );
      }
      params.onSessionReady(session);
    }

    const pendingItems = resettingStaleUploads
      ? [...params.items]
      : params.items.filter((item) => item.status !== 'uploaded');
    if (pendingItems.length > 0) {
      params.onPhaseChange('uploading');
      const batch = await uploadPendingQueueItems(
        pendingItems,
        params.items.length,
        session,
        uploadFn,
        params.signal,
        params.onFileUpdate,
      );
      if (batch.aborted) return { outcome: 'aborted' };
      if (batch.grantExpired) params.onSessionExpired?.();
      if (batch.failedError) return batch.failedError;
    }

    commitStarted = true;
    params.onPhaseChange('creating_order');
    const order = await createCustomerOrder(
      params.shopSlug,
      { uploadSessionId: session.uploadSessionId, idempotencyKey: session.commitIdempotencyKey },
      { signal: params.signal },
    );
    return { outcome: 'success', order };
  } catch (err) {
    if (isRequestAbortedError(err) || params.signal.aborted) return { outcome: 'aborted' };
    const failureKind = classifyUploadFailure(err);
    const statusCode = err instanceof ApiClientError ? err.statusCode : null;
    if (shouldResetUploadSession(statusCode, failureKind, commitStarted)) {
      params.onSessionExpired?.();
    }
    const message = formatFailureMessage(
      err,
      'Unable to send print request right now. Please try again.',
    );
    return { outcome: 'error', failureKind, message };
  }
}
