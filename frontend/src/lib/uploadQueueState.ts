import {
  DEFAULT_FILE_EXPIRY_HOURS,
  detectDisallowedFileSignature,
  detectImageExtensionFromBytes,
  extractSupportedFileExtension,
  verifyFileMagicHeader,
  type FileExpiryHours,
  type InitUploadGrantDto,
  type SupportedUploadMimeType,
  type UploadManifestFileInput,
} from '@printdesk/contracts';
import { canPreviewFileThumbnail, validateCandidateFileSelection } from './orderFormatting';

export type QueueFileStatus = 'ready' | 'uploading' | 'uploaded' | 'failed';

export type CustomerOrderPhase =
  | 'empty'
  | 'selecting'
  | 'ready'
  | 'validating'
  | 'initializing'
  | 'uploading'
  | 'creating_order'
  | 'partial_failure'
  | 'error'
  | 'cancelled'
  | 'success';

export interface CustomerOrderFormFields {
  customerName: string;
  printInstructions: string;
  expiryHours: FileExpiryHours;
  downloadAuthorized: boolean;
}

export const INITIAL_CUSTOMER_FORM_FIELDS: CustomerOrderFormFields = {
  customerName: '',
  printInstructions: '',
  expiryHours: DEFAULT_FILE_EXPIRY_HOURS,
  downloadAuthorized: false,
};

export function omitFieldError(
  errors: Record<string, string>,
  field: string,
): Record<string, string> {
  if (!errors[field]) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
}

export interface UploadQueueItem {
  clientFileId: string;
  file: File;
  originalFilename: string;
  mimeType: SupportedUploadMimeType;
  sizeBytes: number;
  isPdf: boolean;
  previewUrl: string | null;
  status: QueueFileStatus;
  uploadedBytes: number;
  progressPercent: number | null;
  errorMessage: string | null;
}

export interface ActiveUploadSession {
  uploadSessionId: string;
  expiresAtMs: number;
  manifestFingerprint: string;
  initIdempotencyKey: string;
  commitIdempotencyKey: string;
  grantsByClientId: Record<string, InitUploadGrantDto>;
}

export function createClientRequestKey(prefix: string): string {
  const randomPart =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
  return `${prefix}_${randomPart}`.slice(0, 64);
}

export function createUploadQueueItems(
  accepted: ReadonlyArray<{ file: File; mimeType: SupportedUploadMimeType }>,
): UploadQueueItem[] {
  return accepted.map(({ file, mimeType }) => {
    const canPreview =
      canPreviewFileThumbnail(mimeType, file.size) && typeof URL.createObjectURL === 'function';
    return {
      clientFileId: createClientRequestKey('cf'),
      file,
      originalFilename: file.name,
      mimeType,
      sizeBytes: file.size,
      isPdf: mimeType === 'application/pdf',
      previewUrl: canPreview ? URL.createObjectURL(file) : null,
      status: 'ready',
      uploadedBytes: 0,
      progressPercent: 0,
      errorMessage: null,
    };
  });
}

export function revokeUploadQueueUrls(items: readonly UploadQueueItem[]): void {
  if (typeof URL.revokeObjectURL !== 'function') return;
  for (const item of items) {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  }
}

export function toManifestFiles(items: readonly UploadQueueItem[]): UploadManifestFileInput[] {
  return items.map((item) => ({
    clientFileId: item.clientFileId,
    originalFilename: item.originalFilename,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
  }));
}

export function buildCustomerOrderFingerprint(params: {
  shopSlug: string;
  customerName: string;
  printInstructions: string;
  expiryHours: FileExpiryHours;
  downloadAuthorized?: boolean;
  items: readonly UploadQueueItem[];
}): string {
  return JSON.stringify({
    s: params.shopSlug,
    n: params.customerName.trim(),
    p: params.printInstructions.trim(),
    e: params.expiryHours,
    d: Boolean(params.downloadAuthorized),
    f: params.items.map((item) => [
      item.clientFileId,
      item.originalFilename,
      item.mimeType,
      item.sizeBytes,
    ]),
  });
}

export function isReusableUploadSession(
  session: ActiveUploadSession | null,
  fingerprint: string,
  nowMs = Date.now(),
): session is ActiveUploadSession {
  return Boolean(
    session && session.manifestFingerprint === fingerprint && session.expiresAtMs > nowMs + 15_000,
  );
}

export function mergeFilesIntoQueue(
  current: readonly UploadQueueItem[],
  picked: readonly File[],
): { items: UploadQueueItem[]; addedCount: number; message: string | null } {
  const totalBytes = current.reduce((sum, item) => sum + item.sizeBytes, 0);
  const checked = validateCandidateFileSelection(picked, current.length, totalBytes);
  if (checked.accepted.length === 0) {
    return {
      items: [...current],
      addedCount: 0,
      message: checked.rejectedReasons[0] ?? null,
    };
  }
  const added = createUploadQueueItems(checked.accepted);
  return {
    items: [...current, ...added],
    addedCount: added.length,
    message: checked.rejectedReasons[0] ?? null,
  };
}

export function removeQueueItemById(
  current: readonly UploadQueueItem[],
  clientFileId: string,
): UploadQueueItem[] {
  const target = current.find((item) => item.clientFileId === clientFileId);
  if (target) revokeUploadQueueUrls([target]);
  return current.filter((item) => item.clientFileId !== clientFileId);
}

export function patchQueueItem(
  current: readonly UploadQueueItem[],
  clientFileId: string,
  patch: Partial<UploadQueueItem>,
): UploadQueueItem[] {
  return current.map((item) => (item.clientFileId === clientFileId ? { ...item, ...patch } : item));
}

/**
 * Checks leading file magic bytes concurrently in the browser before requesting upload grants so corrupt or disallowed files fail fast.
 */
export async function validateQueueItemsMagicHeaders(
  items: readonly UploadQueueItem[],
): Promise<string | null> {
  const results = await Promise.all(
    items.map(async (item): Promise<string | null> => {
      if (typeof item.file?.slice !== 'function') return null;
      const slice = item.file.slice(0, 64);
      if (typeof slice.arrayBuffer !== 'function') return null;
      const bytes = new Uint8Array(await slice.arrayBuffer());
      const disallowed = detectDisallowedFileSignature(bytes);
      if (disallowed) return `"${item.originalFilename}": ${disallowed}.`;
      if (item.isPdf) {
        if (!verifyFileMagicHeader(bytes, 'pdf').valid) {
          return `"${item.originalFilename}" does not appear to be a valid PDF file.`;
        }
        return null;
      }
      const ext = extractSupportedFileExtension(item.originalFilename);
      if (
        ext &&
        !verifyFileMagicHeader(bytes, ext).valid &&
        !detectImageExtensionFromBytes(bytes)
      ) {
        return `"${item.originalFilename}" does not appear to be a valid image file or is corrupted.`;
      }
      return null;
    }),
  );
  return results.find((msg) => msg !== null) ?? null;
}

/**
 * Returns true when an error invalidates the active staging upload session and requires re-initializing grants.
 */
export function shouldResetUploadSession(
  statusCode: number | null,
  failureKind: string,
  commitStarted: boolean,
): boolean {
  return (
    failureKind === 'expired' ||
    (commitStarted && (failureKind === 'validation' || statusCode === 404))
  );
}
