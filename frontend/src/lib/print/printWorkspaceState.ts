import {
  isDirectBrowserPreviewSupported,
  isOrderFileEditable,
  isOrderFileEligibleForPrint,
  isOrderFileNativePrintable,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import { fetchShopOrderFileBlob } from '../api/operatorOrders';
import { isRequestAbortedError } from '../apiClient';
import { toOperatorErrorMessage } from '../operatorOrderState';
import { resolveAuthOrUiError } from '../sessionStore';
import {
  printImageBatchViaIframe,
  printPdfViaIframe,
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

export interface DirectPrintResult {
  launched: boolean;
  errorMessage: string | null;
}

export function isEditableOrderImage(file: OperatorOrderFileDto): boolean {
  return isOrderFileEditable(file, false);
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
    const typedBlob =
      blob.type === file.mimeType ? blob : new Blob([blob], { type: file.mimeType });
    const objectUrl = URL.createObjectURL(typedBlob);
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

/** Dispatches ready print entries in exact file order, batching consecutive images. */
export async function printLoadedEntriesInOrder(
  entries: readonly LoadedPrintFileEntry[],
): Promise<PrintLaunchOutcome> {
  const ready = entries.filter(
    (e): e is LoadedPrintFileEntry & { objectUrl: string } =>
      e.status === 'ready' && e.objectUrl !== null,
  );
  if (ready.length === 0) return 'unsupported';

  let lastOutcome: PrintLaunchOutcome = 'unsupported';
  let imageBatch: PrintableImageSource[] = [];

  const flushImages = async () => {
    if (imageBatch.length === 0) return;
    const outcome = await printImageBatchViaIframe(imageBatch);
    imageBatch = [];
    if (outcome === 'invoked' || lastOutcome === 'unsupported') {
      lastOutcome = outcome;
    }
  };

  for (const entry of ready) {
    if (entry.file.mimeType === 'application/pdf') {
      await flushImages();
      const outcome = await printPdfViaIframe(entry.objectUrl);
      if (outcome === 'invoked' || lastOutcome === 'unsupported') {
        lastOutcome = outcome;
      }
    } else {
      imageBatch.push({
        id: entry.file.id,
        originalFilename: entry.file.originalFilename,
        objectUrl: entry.objectUrl,
      });
    }
  }
  await flushImages();
  return lastOutcome;
}

/** Fetches authorized blobs and directly opens the native browser print dialog without intermediate preview UI. */
export async function executeDirectOrderPrint(input: {
  shopId: string;
  orderId: string;
  files: readonly OperatorOrderFileDto[];
  selectedFileIds: readonly string[];
  orderExpired: boolean;
  signal: AbortSignal;
}): Promise<DirectPrintResult> {
  if (input.orderExpired) {
    return {
      launched: false,
      errorMessage: 'Order expired. Temporary files were cleared and printing is disabled.',
    };
  }
  const targetFiles = filterPrintableOrderFiles(
    input.files,
    input.selectedFileIds,
    input.orderExpired,
  );
  if (targetFiles.length === 0) {
    return { launched: false, errorMessage: 'No printable files selected.' };
  }

  const loaded: LoadedPrintFileEntry[] = [];
  for (const file of targetFiles) {
    if (input.signal.aborted) {
      revokeLoadedPrintUrls(loaded);
      return { launched: false, errorMessage: null };
    }
    loaded.push(await loadSinglePrintableEntry(input.shopId, input.orderId, file, input.signal));
  }
  if (input.signal.aborted) {
    revokeLoadedPrintUrls(loaded);
    return { launched: false, errorMessage: null };
  }

  const readyCount = loaded.filter((e) => e.status === 'ready').length;
  if (readyCount === 0) {
    const firstErr = loaded.find((e) => e.error)?.error ?? 'Unable to print selected files.';
    revokeLoadedPrintUrls(loaded);
    return { launched: false, errorMessage: firstErr };
  }

  const outcome = await printLoadedEntriesInOrder(loaded);
  const launched = outcome === 'invoked';
  if (launched && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const cleanup = () => revokeLoadedPrintUrls(loaded);
    window.addEventListener('afterprint', cleanup, { once: true });
    globalThis.setTimeout(cleanup, 60_000);
  } else {
    revokeLoadedPrintUrls(loaded);
  }

  if (!launched) {
    return {
      launched: false,
      errorMessage:
        outcome === 'unsupported'
          ? 'Direct native printing is not supported in this browser for the selected files.'
          : 'Browser could not open the native print dialog for the selected files.',
    };
  }
  const skipped = loaded.find((e) => e.status !== 'ready' && e.error);
  return { launched: true, errorMessage: skipped?.error ?? null };
}

/** Prints a single loaded file directly through the centralized native print pipeline. */
export async function printSingleLoadedEntry(
  entry: LoadedPrintFileEntry,
  orderExpired: boolean,
): Promise<DirectPrintResult> {
  if (!isOrderFileNativePrintable(entry.file, orderExpired)) {
    return {
      launched: false,
      errorMessage: orderExpired
        ? 'Order expired. Temporary files were cleared and printing is disabled.'
        : (entry.error ?? 'Selected file cannot be printed directly in this browser.'),
    };
  }
  if (entry.status !== 'ready' || !entry.objectUrl) {
    return {
      launched: false,
      errorMessage: entry.error ?? 'File is not ready for printing yet.',
    };
  }
  const outcome = await printLoadedEntriesInOrder([entry]);
  const launched = outcome === 'invoked';
  return {
    launched,
    errorMessage: launched
      ? null
      : outcome === 'unsupported'
        ? 'Direct native printing is not supported in this browser for this file.'
        : 'Browser could not open the native print dialog for this file.',
  };
}
