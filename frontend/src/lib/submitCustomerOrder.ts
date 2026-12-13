import type { CreateOrderResponse, FileExpiryHours } from '@printdesk/contracts';
import {
  createCustomerOrder,
  initCustomerUploadSession,
  uploadFileToPresignedUrl,
  type PresignedUploadTransport,
} from './api/orders';
import { ApiClientError, isRequestAbortedError } from './apiClient';
import { validateCustomerOrderForm } from './orderFormatting';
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
  toQueueProgressPatch,
  type UploadFailureKind,
} from './uploadUiState';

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

function offlineErrorResult(): SubmitCustomerOrderResult {
  const err = new ApiClientError(0, 'OFFLINE', 'You are offline.');
  return {
    outcome: 'error',
    failureKind: 'offline',
    message: formatFailureMessage(err, err.message),
  };
}

/**
 * Orchestrates validation, upload session reuse, byte-tracked PUTs, and automatic order commit.
 */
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
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return offlineErrorResult();

  const uploadFn = params.transport ?? uploadFileToPresignedUrl;
  const fingerprint = buildCustomerOrderFingerprint({ ...params, downloadAuthorized });

  let session = isReusableUploadSession(params.activeSession, fingerprint)
    ? params.activeSession
    : null;
  let commitStarted = false;

  try {
    if (!session) {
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
      params.onSessionReady(session);
    }

    const pendingItems = params.items.filter((item) => item.status !== 'uploaded');
    if (pendingItems.length > 0) {
      params.onPhaseChange('uploading');
      let failedCount = 0;
      let lastFailureKind: UploadFailureKind = 'network';
      let lastFailureMessage: string | null = null;
      let grantExpired = false;

      const setIdleOrFailed = (
        id: string,
        status: 'ready' | 'uploading' | 'failed',
        msg: string | null,
      ) =>
        params.onFileUpdate(id, {
          status,
          uploadedBytes: 0,
          progressPercent: 0,
          errorMessage: msg,
        });

      for (const item of pendingItems) {
        if (params.signal.aborted) return { outcome: 'aborted' };
        const grant = session.grantsByClientId[item.clientFileId];
        if (!grant) {
          failedCount += 1;
          grantExpired = true;
          setIdleOrFailed(
            item.clientFileId,
            'failed',
            'Upload authorization expired. Retry to request a fresh link.',
          );
          continue;
        }

        let lastPercentSent: number | null | undefined = 0;
        setIdleOrFailed(item.clientFileId, 'uploading', null);

        try {
          await uploadFn({
            grant,
            file: item.file,
            signal: params.signal,
            onProgress: (update) => {
              const patch = toQueueProgressPatch(item.sizeBytes, update);
              if (patch.progressPercent === lastPercentSent) return;
              lastPercentSent = patch.progressPercent;
              params.onFileUpdate(item.clientFileId, patch);
            },
          });
          params.onFileUpdate(item.clientFileId, {
            status: 'uploaded',
            uploadedBytes: item.sizeBytes,
            progressPercent: 100,
            errorMessage: null,
          });
        } catch (err) {
          if (isRequestAbortedError(err) || params.signal.aborted) {
            setIdleOrFailed(item.clientFileId, 'ready', null);
            return { outcome: 'aborted' };
          }
          failedCount += 1;
          lastFailureKind = classifyUploadFailure(err);
          if (lastFailureKind === 'expired') grantExpired = true;
          const msg = formatFailureMessage(err, 'Upload failed. Please retry.');
          lastFailureMessage = msg;
          setIdleOrFailed(item.clientFileId, 'failed', msg);
        }
      }

      if (grantExpired) params.onSessionExpired?.();
      if (failedCount > 0) {
        const uploadedCount = params.items.length - failedCount;
        if (uploadedCount === 0) {
          return {
            outcome: 'error',
            failureKind: lastFailureKind,
            message:
              lastFailureMessage ?? 'Files could not be uploaded. Check your connection and retry.',
          };
        }
        return {
          outcome: 'partial_failure',
          failureKind: lastFailureKind,
          message: `${failedCount} file(s) failed to upload. Already uploaded files stay saved — retry remaining files below.`,
        };
      }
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
    if (
      shouldResetUploadSession(
        err instanceof ApiClientError ? err.statusCode : null,
        failureKind,
        commitStarted,
      )
    ) {
      params.onSessionExpired?.();
    }
    const message = formatFailureMessage(
      err,
      'Unable to send print request right now. Please try again.',
    );
    return { outcome: 'error', failureKind, message };
  }
}
