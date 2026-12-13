import {
  isAssetReadyForAccess,
  isDirectBrowserPreviewSupported,
  isOrderFileEligibleForPrint,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import { fetchShopOrderFileBlob } from '../api/operatorOrders';
import { isRequestAbortedError } from '../apiClient';
import { toOperatorErrorMessage } from '../operatorOrderState';
import { resolveAuthOrUiError } from '../sessionStore';
import {
  openPdfInNewTabForPrint,
  printImageBatchViaIframe,
  printPdfIframeElement,
  waitForPdfIframeReady,
  type PrintableImageSource,
  type PrintLaunchOutcome,
} from './nativePrintRunner';

export type LoadedPrintFileStatus = 'loading' | 'ready' | 'unsupported' | 'error';

export interface LoadedPrintFileEntry {
  file: OperatorOrderFileDto;
  status: LoadedPrintFileStatus;
  objectUrl: string | null;
  error: string | null;
}

export type PrintWorkspacePhase =
  | 'loading'
  | 'ready'
  | 'launching_print'
  | 'awaiting_confirmation'
  | 'cancelled'
  | 'error'
  | 'expired';

export function isEditableOrderImage(file: OperatorOrderFileDto): boolean {
  return (
    isAssetReadyForAccess(file.scanStatus) &&
    file.mimeType !== 'application/pdf' &&
    isDirectBrowserPreviewSupported(file.mimeType)
  );
}

export function classifySelectedPrintFiles(files: readonly OperatorOrderFileDto[]): {
  pdfFiles: OperatorOrderFileDto[];
  imageFiles: OperatorOrderFileDto[];
  allImagesOnly: boolean;
} {
  const pdfFiles = files.filter((f) => f.mimeType === 'application/pdf');
  const imageFiles = files.filter((f) => f.mimeType !== 'application/pdf');
  return { pdfFiles, imageFiles, allImagesOnly: pdfFiles.length === 0 && imageFiles.length > 0 };
}

export function filterPrintableOrderFiles(
  files: readonly OperatorOrderFileDto[],
  selectedIds: readonly string[],
  orderExpired: boolean,
): OperatorOrderFileDto[] {
  const wanted = new Set(selectedIds);
  return files.filter((f) => wanted.has(f.id) && isOrderFileEligibleForPrint(f, orderExpired));
}

export function revokeLoadedPrintUrls(entries: readonly LoadedPrintFileEntry[]): void {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
  for (const entry of entries) {
    if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
  }
}

export function collectPrintableImages(
  entries: readonly LoadedPrintFileEntry[],
): PrintableImageSource[] {
  return entries
    .filter(
      (e): e is LoadedPrintFileEntry & { objectUrl: string } =>
        e.status === 'ready' && e.objectUrl !== null && e.file.mimeType !== 'application/pdf',
    )
    .map((e) => ({
      id: e.file.id,
      originalFilename: e.file.originalFilename,
      objectUrl: e.objectUrl,
    }));
}

export async function loadSinglePrintableEntry(
  shopId: string,
  orderId: string,
  file: OperatorOrderFileDto,
  signal: AbortSignal,
): Promise<LoadedPrintFileEntry> {
  if (!isDirectBrowserPreviewSupported(file.mimeType)) {
    return {
      file,
      status: 'unsupported',
      objectUrl: null,
      error: `${file.extension.toUpperCase()} preview/printing is not natively supported by most browsers.`,
    };
  }
  try {
    const { blob } = await fetchShopOrderFileBlob(shopId, orderId, file.id, { signal });
    if (signal.aborted) {
      return { file, status: 'error', objectUrl: null, error: null };
    }
    const objectUrl = URL.createObjectURL(blob);
    return { file, status: 'ready', objectUrl, error: null };
  } catch (err) {
    if (isRequestAbortedError(err) || signal.aborted) {
      return { file, status: 'error', objectUrl: null, error: null };
    }
    const msg = resolveAuthOrUiError(
      err,
      toOperatorErrorMessage(err, 'Unable to load file for printing.'),
    );
    return { file, status: 'error', objectUrl: null, error: msg ?? 'Unable to load file.' };
  }
}

export function derivePrintWorkspacePhase(
  entries: readonly LoadedPrintFileEntry[],
  orderExpired: boolean,
  explicitPhase: PrintWorkspacePhase | null,
): PrintWorkspacePhase {
  if (orderExpired) return 'expired';
  if (entries.some((e) => e.status === 'loading')) return 'loading';
  if (entries.length === 0 || !entries.some((e) => e.status === 'ready')) return 'error';
  return explicitPhase ?? 'ready';
}

export function getPrintPrimaryCtaLabel(
  phase: PrintWorkspacePhase,
  allImagesOnly: boolean,
  readyCount: number,
  activeFilename?: string,
  activeStatus?: LoadedPrintFileStatus,
): string {
  if (phase === 'loading') return 'Loading files…';
  if (phase === 'expired') return 'Files expired';
  if (phase === 'launching_print') return 'Opening print dialog…';
  if (!allImagesOnly && activeStatus === 'unsupported') return 'Preview unsupported';
  if (!allImagesOnly && activeStatus === 'error') return 'File unavailable';
  if (phase === 'awaiting_confirmation' || phase === 'error') return 'Retry Print';
  if (allImagesOnly) return `Print Images (${readyCount})`;
  return `Print ${activeFilename ?? 'Document'}`;
}

export function resolvePrintOutcomeFeedback(outcome: PrintLaunchOutcome): {
  phase: PrintWorkspacePhase;
  message: string;
} {
  if (outcome === 'invoked') {
    return {
      phase: 'awaiting_confirmation',
      message:
        'Native print dialog opened. Confirm actual print output below or retry if cancelled.',
    };
  }
  if (outcome === 'opened_tab') {
    return {
      phase: 'awaiting_confirmation',
      message:
        'Opened PDF in a new print tab. Press Print if the dialog did not open automatically.',
    };
  }
  return {
    phase: 'error',
    message: 'Browser could not open inline print dialog. Use Open PDF in tab or tap Retry Print.',
  };
}

export async function dispatchNativePrintJob(input: {
  allImagesOnly: boolean;
  entries: readonly LoadedPrintFileEntry[];
  activeEntry: LoadedPrintFileEntry | null;
  pdfIframe: HTMLIFrameElement | null;
  pdfIframeLoaded?: boolean;
}): Promise<PrintLaunchOutcome> {
  if (input.allImagesOnly) {
    return printImageBatchViaIframe(collectPrintableImages(input.entries));
  }
  const active = input.activeEntry;
  if (!active || active.status !== 'ready' || !active.objectUrl) return 'unsupported';
  if (active.file.mimeType === 'application/pdf') {
    if (!input.pdfIframeLoaded) await waitForPdfIframeReady(input.pdfIframe);
    const inlineOutcome = printPdfIframeElement(input.pdfIframe);
    return inlineOutcome === 'invoked' ? inlineOutcome : openPdfInNewTabForPrint(active.objectUrl);
  }
  return printImageBatchViaIframe([
    {
      id: active.file.id,
      originalFilename: active.file.originalFilename,
      objectUrl: active.objectUrl,
    },
  ]);
}
