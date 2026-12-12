import type { CreateOrderResponse } from '@printdesk/contracts';
import { ApiClientError, toUiErrorMessage } from './apiClient';
import type { UploadTransferProgress } from './api/orders';
import { formatFileSize } from './orderFormatting';
import type { SubmitCustomerOrderResult } from './submitCustomerOrder';
import type { CustomerOrderPhase, UploadQueueItem } from './uploadQueueState';

export type UploadFailureKind =
  | 'validation'
  | 'network'
  | 'timeout'
  | 'offline'
  | 'cancelled'
  | 'unauthorized'
  | 'forbidden'
  | 'expired'
  | 'service_unavailable'
  | 'server';

export interface OverallTransferSummary {
  totalFiles: number;
  uploadedFiles: number;
  failedFiles: number;
  activeStep: number;
  totalBytes: number;
  transferredBytes: number;
  percent: number | null;
}

const ERROR_CODE_MAP: Record<string, UploadFailureKind> = {
  ABORTED: 'cancelled',
  OFFLINE: 'offline',
  TIMEOUT: 'timeout',
  NETWORK_ERROR: 'network',
  VALIDATION_ERROR: 'validation',
  UNAUTHORIZED: 'unauthorized',
  FORBIDDEN: 'forbidden',
  EXPIRED: 'expired',
  SERVICE_UNAVAILABLE: 'service_unavailable',
  RATE_LIMITED: 'service_unavailable',
};

const FAILURE_MESSAGES: Partial<Record<UploadFailureKind, string>> = {
  offline: 'You are offline. Reconnect to the internet and tap Try Again.',
  timeout: 'Connection timed out. Tap Try Again to continue.',
  network: 'Network interruption occurred. Your completed files stay saved — tap Try Again.',
  expired: 'Your upload session expired. Tap Try Again for a fresh upload link.',
  unauthorized: 'This upload link is no longer permitted. Refresh or try again.',
  forbidden: 'This upload link is no longer permitted. Refresh or try again.',
  service_unavailable: 'PrintDesk upload service is temporarily busy. Please try again shortly.',
};

export function classifyUploadFailure(error: unknown): UploadFailureKind {
  if (!(error instanceof ApiClientError)) return 'server';
  return ERROR_CODE_MAP[error.code] ?? (error.statusCode === 410 ? 'expired' : 'server');
}

export function formatFailureMessage(error: unknown, fallback: string): string {
  return FAILURE_MESSAGES[classifyUploadFailure(error)] ?? toUiErrorMessage(error, fallback);
}

/** Converts byte telemetry or legacy percentage updates into bounded queue item metrics. */
export function toQueueProgressPatch(
  fileSizeBytes: number,
  update: UploadTransferProgress | number,
): Pick<UploadQueueItem, 'uploadedBytes' | 'progressPercent'> {
  if (typeof update === 'number') {
    const pct = Math.min(100, Math.max(0, Math.round(update)));
    return { uploadedBytes: Math.round((fileSizeBytes * pct) / 100), progressPercent: pct };
  }
  if (!update.lengthComputable || update.totalBytes <= 0) {
    return {
      uploadedBytes: Math.min(fileSizeBytes, Math.max(0, update.loadedBytes)),
      progressPercent: null,
    };
  }
  const boundedLoaded = Math.min(fileSizeBytes, Math.max(0, update.loadedBytes));
  const pct = Math.min(
    100,
    Math.max(0, Math.round((update.loadedBytes / update.totalBytes) * 100)),
  );
  return { uploadedBytes: boundedLoaded, progressPercent: pct };
}

/** Computes aggregate upload progress strictly from real transferred bytes and file states. */
export function computeOverallTransferProgress(
  items: readonly UploadQueueItem[],
): OverallTransferSummary {
  let uploadedFiles = 0;
  let failedFiles = 0;
  let uploadingFiles = 0;
  let totalBytes = 0;
  let transferredBytes = 0;
  let anyIndeterminate = false;

  for (const item of items) {
    totalBytes += item.sizeBytes;
    if (item.status === 'uploaded') {
      uploadedFiles += 1;
      transferredBytes += item.sizeBytes;
    } else if (item.status === 'failed') {
      failedFiles += 1;
    } else if (item.status === 'uploading') {
      uploadingFiles += 1;
      transferredBytes += item.uploadedBytes;
      if (item.progressPercent === null) anyIndeterminate = true;
    }
  }

  const totalFiles = items.length;
  const activeStep =
    totalFiles === 0 ? 0 : Math.min(totalFiles, uploadedFiles + (uploadingFiles > 0 ? 1 : 0));
  const percent =
    anyIndeterminate || totalBytes <= 0
      ? null
      : Math.min(100, Math.max(0, Math.round((transferredBytes / totalBytes) * 100)));

  return {
    totalFiles,
    uploadedFiles,
    failedFiles,
    activeStep,
    totalBytes,
    transferredBytes,
    percent,
  };
}

const PHASE_META: Partial<Record<CustomerOrderPhase, { cta: string; announcement?: string }>> = {
  validating: { cta: 'Checking files…', announcement: 'Checking selected files.' },
  initializing: { cta: 'Checking files…', announcement: 'Checking selected files.' },
  creating_order: { cta: 'Sending request…', announcement: 'Sending print request to shop.' },
  cancelled: { cta: 'Send to Print Shop', announcement: 'Upload cancelled.' },
  error: { cta: 'Try Again' },
};

/** Resolves the single authoritative primary CTA label for the active storefront phase. */
export function getCustomerUploadCtaLabel(
  phase: CustomerOrderPhase,
  summary: OverallTransferSummary,
): string {
  if (phase === 'uploading') {
    const base = `Uploading ${summary.activeStep} of ${summary.totalFiles}`;
    return summary.percent !== null ? `${base} · ${summary.percent}%` : `${base}…`;
  }
  if (phase === 'partial_failure') {
    return summary.failedFiles === 1
      ? 'Retry 1 Failed File'
      : `Retry ${summary.failedFiles} Failed Files`;
  }
  return PHASE_META[phase]?.cta ?? 'Send to Print Shop';
}

export function getPhaseAnnouncement(
  phase: CustomerOrderPhase,
  summary: OverallTransferSummary,
): string | undefined {
  if (phase === 'uploading') return `Uploading ${summary.totalFiles} file(s).`;
  return PHASE_META[phase]?.announcement;
}

export function formatFooterSelectionSummary(summary: OverallTransferSummary): string | undefined {
  if (summary.totalFiles <= 0) return undefined;
  return `${summary.totalFiles} ${summary.totalFiles === 1 ? 'file' : 'files'} · ${formatFileSize(summary.totalBytes)}`;
}

const BUSY_PHASES: ReadonlySet<CustomerOrderPhase> = new Set([
  'validating',
  'initializing',
  'uploading',
  'creating_order',
]);

export function isBusyUploadPhase(phase: CustomerOrderPhase): boolean {
  return BUSY_PHASES.has(phase);
}

export function resetExpiredQueueItems(items: readonly UploadQueueItem[]): UploadQueueItem[] {
  return items.map((item) =>
    item.status === 'uploaded'
      ? { ...item, status: 'ready', uploadedBytes: 0, progressPercent: 0 }
      : item,
  );
}

export interface UploadUiFeedback {
  phase: CustomerOrderPhase;
  failureKind: UploadFailureKind | null;
  fieldErrors: Record<string, string>;
  bannerMessage: string | null;
  createdOrder: CreateOrderResponse | null;
}

export const INITIAL_UPLOAD_FEEDBACK: UploadUiFeedback = {
  phase: 'empty',
  failureKind: null,
  fieldErrors: {},
  bannerMessage: null,
  createdOrder: null,
};

export function mapSubmissionResultToFeedback(
  result: SubmitCustomerOrderResult,
  hasFiles: boolean,
): UploadUiFeedback {
  if (result.outcome === 'aborted') {
    return {
      ...INITIAL_UPLOAD_FEEDBACK,
      phase: 'cancelled',
      bannerMessage:
        'Upload cancelled. Completed files stay ready — tap Send to Print Shop to resume.',
    };
  }
  if (result.outcome === 'validation_error') {
    return {
      ...INITIAL_UPLOAD_FEEDBACK,
      phase: hasFiles ? 'ready' : 'empty',
      failureKind: 'validation',
      fieldErrors: result.fieldErrors,
      bannerMessage: result.fieldErrors['form'] ?? null,
    };
  }
  if (result.outcome === 'success') {
    return { ...INITIAL_UPLOAD_FEEDBACK, phase: 'success', createdOrder: result.order };
  }
  return {
    ...INITIAL_UPLOAD_FEEDBACK,
    phase: result.outcome === 'partial_failure' ? 'partial_failure' : 'error',
    failureKind: result.failureKind,
    bannerMessage: result.message,
  };
}

export function focusFormFieldByError(
  form: HTMLFormElement | null,
  field: string | undefined,
): void {
  if (!form) return;
  const selector =
    field === 'customerName'
      ? '[name="customerName"]'
      : field === 'printInstructions'
        ? '[name="printInstructions"]'
        : '#customer-file-trigger';
  const target =
    form.querySelector<HTMLElement>(selector) ??
    form.querySelector<HTMLElement>('#customer-file-trigger');
  target?.focus();
  target?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
}
