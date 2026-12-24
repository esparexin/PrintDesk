import { isRequestAbortedError } from './apiClient';
import type { PresignedUploadTransport } from './api/orders';
import type { ActiveUploadSession, UploadQueueItem } from './uploadQueueState';
import {
  classifyUploadFailure,
  formatFailureMessage,
  toQueueProgressPatch,
  type UploadFailureKind,
} from './uploadUiState';

export const STOREFRONT_UPLOAD_CONCURRENCY = 2;

interface UploadBatchOutcome {
  aborted: boolean;
  grantExpired: boolean;
  failedError: {
    outcome: 'error' | 'partial_failure';
    failureKind: UploadFailureKind;
    message: string;
  } | null;
}

/** Uploads pending queue items concurrently with bounded workers and byte-progress updates. */
export async function uploadPendingQueueItems(
  pendingItems: readonly UploadQueueItem[],
  totalCount: number,
  session: ActiveUploadSession,
  uploadFn: PresignedUploadTransport,
  signal: AbortSignal,
  onFileUpdate: (clientFileId: string, patch: Partial<UploadQueueItem>) => void,
): Promise<UploadBatchOutcome> {
  let failedCount = 0;
  let lastFailureKind: UploadFailureKind = 'network';
  let lastFailureMessage: string | null = null;
  let grantExpired = false;
  let nextIndex = 0;
  let aborted = false;

  const patchStatus = (id: string, status: 'ready' | 'uploading' | 'failed', msg: string | null) =>
    onFileUpdate(id, { status, uploadedBytes: 0, progressPercent: 0, errorMessage: msg });

  const runUploadWorker = async () => {
    while (!aborted) {
      if (signal.aborted) {
        aborted = true;
        return;
      }
      const item = pendingItems[nextIndex++];
      if (!item) return;
      const grant = session.grantsByClientId[item.clientFileId];
      if (!grant) {
        failedCount += 1;
        grantExpired = true;
        patchStatus(
          item.clientFileId,
          'failed',
          'Upload authorization expired. Retry to request a fresh link.',
        );
        continue;
      }
      let lastPercentSent: number | null | undefined = 0;
      patchStatus(item.clientFileId, 'uploading', null);
      try {
        await uploadFn({
          grant,
          file: item.file,
          signal,
          onProgress: (update) => {
            const patch = toQueueProgressPatch(item.sizeBytes, update);
            if (patch.progressPercent === lastPercentSent) return;
            lastPercentSent = patch.progressPercent;
            onFileUpdate(item.clientFileId, patch);
          },
        });
        onFileUpdate(item.clientFileId, {
          status: 'uploaded',
          uploadedBytes: item.sizeBytes,
          progressPercent: 100,
          errorMessage: null,
        });
      } catch (err) {
        if (isRequestAbortedError(err) || signal.aborted) {
          patchStatus(item.clientFileId, 'ready', null);
          aborted = true;
          return;
        }
        failedCount += 1;
        lastFailureKind = classifyUploadFailure(err);
        if (lastFailureKind === 'expired') grantExpired = true;
        lastFailureMessage = formatFailureMessage(err, 'Upload failed. Please retry.');
        patchStatus(item.clientFileId, 'failed', lastFailureMessage);
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(STOREFRONT_UPLOAD_CONCURRENCY, pendingItems.length) }, () =>
      runUploadWorker(),
    ),
  );
  if (aborted || signal.aborted) return { aborted: true, grantExpired, failedError: null };
  if (failedCount === 0) return { aborted: false, grantExpired, failedError: null };

  const noUploadedFiles = totalCount - failedCount === 0;
  const fallbackErr = 'Files could not be uploaded. Check your connection and retry.';
  return {
    aborted: false,
    grantExpired,
    failedError: {
      outcome: noUploadedFiles ? 'error' : 'partial_failure',
      failureKind: lastFailureKind,
      message: noUploadedFiles
        ? (lastFailureMessage ?? fallbackErr)
        : `${failedCount} file(s) failed to upload. Already uploaded files stay saved — retry remaining files below.`,
    },
  };
}
