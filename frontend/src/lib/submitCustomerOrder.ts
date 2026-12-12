import type { CreateOrderResponse, FileExpiryHours } from '@printdesk/contracts';
import {
  createCustomerOrder,
  initCustomerUploadSession,
  uploadFileToPresignedUrl,
  type PresignedUploadTransport,
} from './api/orders';
import { isRequestAbortedError, toUiErrorMessage } from './apiClient';
import { validateCustomerOrderForm } from './orderFormatting';
import {
  buildCustomerOrderFingerprint,
  createClientRequestKey,
  isReusableUploadSession,
  toManifestFiles,
  type ActiveUploadSession,
  type UploadQueueItem,
} from './uploadQueueState';

export interface SubmitCustomerOrderParams {
  shopSlug: string;
  customerName: string;
  printInstructions: string;
  expiryHours: FileExpiryHours;
  items: readonly UploadQueueItem[];
  activeSession: ActiveUploadSession | null;
  signal: AbortSignal;
  transport?: PresignedUploadTransport | undefined;
  onPhaseChange: (phase: 'initializing' | 'uploading' | 'creating_order') => void;
  onSessionReady: (session: ActiveUploadSession) => void;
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
  | { outcome: 'partial_failure'; message: string }
  | { outcome: 'aborted' }
  | { outcome: 'error'; message: string };

/**
 * Orchestrates upload session initialization/reuse, per-file PUT progress, and automatic order commit.
 */
export async function executeCustomerOrderSubmission(
  params: SubmitCustomerOrderParams,
): Promise<SubmitCustomerOrderResult> {
  const validation = validateCustomerOrderForm({
    customerName: params.customerName,
    printInstructions: params.printInstructions,
    expiryHours: params.expiryHours,
    idempotencyKey: 'validation_placeholder_key',
    files: toManifestFiles(params.items),
  });
  if (!validation.success) {
    return {
      outcome: 'validation_error',
      fieldErrors: validation.fieldErrors,
      message: validation.fieldErrors['files'] ?? validation.message,
      firstErrorField: Object.keys(validation.fieldErrors)[0] ?? 'customerName',
    };
  }

  const uploadFn = params.transport ?? uploadFileToPresignedUrl;
  const fingerprint = buildCustomerOrderFingerprint({
    shopSlug: params.shopSlug,
    customerName: params.customerName,
    printInstructions: params.printInstructions,
    expiryHours: params.expiryHours,
    items: params.items,
  });

  let session = isReusableUploadSession(params.activeSession, fingerprint)
    ? params.activeSession
    : null;

  try {
    if (!session) {
      params.onPhaseChange('initializing');
      const initIdempotencyKey = createClientRequestKey('init');
      const initRes = await initCustomerUploadSession(
        params.shopSlug,
        {
          customerName: params.customerName.trim(),
          printInstructions: params.printInstructions.trim(),
          expiryHours: params.expiryHours,
          idempotencyKey: initIdempotencyKey,
          files: toManifestFiles(params.items),
        },
        { signal: params.signal },
      );

      const grantsByClientId: ActiveUploadSession['grantsByClientId'] = {};
      for (const grant of initRes.grants) {
        grantsByClientId[grant.clientFileId] = grant;
      }
      session = {
        uploadSessionId: initRes.uploadSessionId,
        expiresAtMs: Date.parse(initRes.expiresAt),
        manifestFingerprint: fingerprint,
        initIdempotencyKey,
        commitIdempotencyKey: createClientRequestKey('ord'),
        grantsByClientId,
      };
      params.onSessionReady(session);
    }

    const pendingItems = params.items.filter((item) => item.status !== 'uploaded');
    if (pendingItems.length > 0) {
      params.onPhaseChange('uploading');
      let failedCount = 0;

      for (const item of pendingItems) {
        if (params.signal.aborted) return { outcome: 'aborted' };
        const grant = session.grantsByClientId[item.clientFileId];
        if (!grant) {
          failedCount += 1;
          params.onFileUpdate(item.clientFileId, {
            status: 'failed',
            progressPercent: 0,
            errorMessage: 'Missing upload authorization. Please retry.',
          });
          continue;
        }

        params.onFileUpdate(item.clientFileId, {
          status: 'uploading',
          progressPercent: 0,
          errorMessage: null,
        });

        try {
          await uploadFn({
            grant,
            file: item.file,
            signal: params.signal,
            onProgress: (percent) => {
              params.onFileUpdate(item.clientFileId, { progressPercent: percent });
            },
          });
          params.onFileUpdate(item.clientFileId, {
            status: 'uploaded',
            progressPercent: 100,
            errorMessage: null,
          });
        } catch (err) {
          if (isRequestAbortedError(err) || params.signal.aborted) {
            return { outcome: 'aborted' };
          }
          failedCount += 1;
          params.onFileUpdate(item.clientFileId, {
            status: 'failed',
            progressPercent: 0,
            errorMessage: toUiErrorMessage(err, 'Upload failed. Please retry.'),
          });
        }
      }

      if (failedCount > 0) {
        return {
          outcome: 'partial_failure',
          message:
            failedCount === params.items.length
              ? 'Files could not be uploaded. Check your connection and retry.'
              : `${failedCount} file(s) failed to upload. Already uploaded files stay saved — retry remaining files below.`,
        };
      }
    }

    params.onPhaseChange('creating_order');
    const order = await createCustomerOrder(
      params.shopSlug,
      { uploadSessionId: session.uploadSessionId, idempotencyKey: session.commitIdempotencyKey },
      { signal: params.signal },
    );
    return { outcome: 'success', order };
  } catch (err) {
    if (isRequestAbortedError(err) || params.signal.aborted) {
      return { outcome: 'aborted' };
    }
    return {
      outcome: 'error',
      message: toUiErrorMessage(err, 'Unable to send print request right now. Please try again.'),
    };
  }
}
