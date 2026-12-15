import {
  EXTENSION_MIME_ALLOWLIST,
  FILE_EXPIRY_HOURS_OPTIONS,
  FILE_UPLOAD_POLICY,
  InitUploadSessionSchema,
  SUPPORTED_UPLOAD_MIME_TYPES,
  TARGET_V1_FILE_EXTENSIONS,
  extractSupportedFileExtension,
  isAssetReadyForAccess,
  isExtensionMatchingMimeType,
  isOrderFileEditable,
  type AssetScanStatus,
  type FileExpiryHours,
  type InitUploadSessionInput,
  type OrderStatus,
  type SupportedUploadMimeType,
  type UploadManifestFileInput,
} from '@printdesk/contracts';
import { validateWithSchema } from './validation';

export const ACCEPTED_UPLOAD_INPUT_ATTR = [
  ...TARGET_V1_FILE_EXTENSIONS.map((ext) => `.${ext}`),
  ...SUPPORTED_UPLOAD_MIME_TYPES,
].join(',');

export const EXPIRY_SELECT_OPTIONS = FILE_EXPIRY_HOURS_OPTIONS.map((hours) => ({
  value: String(hours),
  label: hours === 24 ? '24 hours (Recommended)' : hours === 1 ? '1 hour' : `${hours} hours`,
}));

export const ORDER_STATUS_INFO: Record<OrderStatus, { label: string; summary: string }> = {
  RECEIVED: {
    label: 'Received',
    summary: 'Your print request is queued at the shop counter.',
  },
  IN_PROGRESS: {
    label: 'In progress',
    summary: 'The print operator is preparing or printing your files.',
  },
  READY_FOR_PICKUP: {
    label: 'Ready for pickup',
    summary: 'Your order is printed and ready to collect at the counter.',
  },
  COLLECTED: {
    label: 'Collected',
    summary: 'This print order has been marked collected.',
  },
};

export const ORDER_STATUS_BADGE_TONE: Record<
  OrderStatus,
  'accent' | 'warning' | 'success' | 'neutral'
> = {
  RECEIVED: 'accent',
  IN_PROGRESS: 'warning',
  READY_FOR_PICKUP: 'success',
  COLLECTED: 'neutral',
};

export const FILE_SCAN_LABELS: Record<AssetScanStatus, string> = {
  PENDING_SCAN: 'Security check in progress',
  VALIDATED: 'Validated · ready',
  CLEAN: 'Verified ready',
  INFECTED: 'Blocked by security scan',
  FAILED: 'Could not be verified',
};

const PREVIEWABLE_IMAGE_MIMES = new Set<SupportedUploadMimeType>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/avif',
  'image/gif',
]);

export const AUTO_THUMBNAIL_MAX_BYTES = 2 * 1024 * 1024;

export function canPreviewFileThumbnail(
  mimeType: SupportedUploadMimeType,
  sizeBytes?: number,
): boolean {
  if (!PREVIEWABLE_IMAGE_MIMES.has(mimeType)) return false;
  return sizeBytes === undefined || (sizeBytes > 0 && sizeBytes <= AUTO_THUMBNAIL_MAX_BYTES);
}

/** Returns ready (VALIDATED or CLEAN) browser-editable customer image files matching optional selectedFileIds. */
export function selectEditableOrderImages<
  T extends { id: string; scanStatus: AssetScanStatus; mimeType: SupportedUploadMimeType },
>(files: readonly T[], selectedIds?: readonly string[], orderExpired = false): T[] {
  return files.filter(
    (f) => isOrderFileEditable(f, orderExpired) && (!selectedIds || selectedIds.includes(f.id)),
  );
}

/**
 * Resolves a supported MIME type from browser metadata or the authoritative filename extension map.
 */
export function resolveSupportedMimeType(
  file: Pick<File, 'name' | 'type'>,
): SupportedUploadMimeType | null {
  const ext = extractSupportedFileExtension(file.name);
  if (!ext) return null;
  const rawType = file.type.trim().toLowerCase();
  const normalized = rawType === 'image/jpg' ? 'image/jpeg' : rawType;
  if (
    SUPPORTED_UPLOAD_MIME_TYPES.includes(normalized as SupportedUploadMimeType) &&
    isExtensionMatchingMimeType(ext, normalized as SupportedUploadMimeType)
  ) {
    return normalized as SupportedUploadMimeType;
  }
  return EXTENSION_MIME_ALLOWLIST[ext][0] ?? null;
}

export function parseExpiryHoursValue(raw: string): FileExpiryHours {
  const numeric = Number(raw);
  return FILE_EXPIRY_HOURS_OPTIONS.includes(numeric as FileExpiryHours)
    ? (numeric as FileExpiryHours)
    : 24;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatLocalDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Unavailable';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

export function formatRemainingCountdown(expiresAtIso: string, nowMs: number): string {
  const targetMs = Date.parse(expiresAtIso);
  if (Number.isNaN(targetMs)) return 'Unavailable';
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return 'Expired';
  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) return `${totalMinutes}m remaining`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m remaining` : `${hours}h remaining`;
}

export interface FileBatchCheckResult {
  accepted: Array<{ file: File; mimeType: SupportedUploadMimeType }>;
  rejectedReasons: string[];
}

/**
 * Validates newly picked customer files against shared V1 extensions, individual bounds, and order totals.
 */
export function validateCandidateFileSelection(
  pickedFiles: readonly File[],
  existingCount: number,
  existingTotalBytes: number,
): FileBatchCheckResult {
  const accepted: Array<{ file: File; mimeType: SupportedUploadMimeType }> = [];
  const rejectedReasons: string[] = [];
  let count = existingCount;
  let totalBytes = existingTotalBytes;

  for (const file of pickedFiles) {
    if (count >= FILE_UPLOAD_POLICY.maxFilesPerOrder) {
      rejectedReasons.push(
        `Maximum ${FILE_UPLOAD_POLICY.maxFilesPerOrder} files allowed per request.`,
      );
      break;
    }
    const mimeType = resolveSupportedMimeType(file);
    if (!mimeType) {
      rejectedReasons.push(`"${file.name}" is not a supported PDF or image format.`);
      continue;
    }
    if (file.size < FILE_UPLOAD_POLICY.minBytes) {
      rejectedReasons.push(`"${file.name}" appears empty.`);
      continue;
    }
    if (file.size > FILE_UPLOAD_POLICY.maxFileSizeBytes) {
      rejectedReasons.push(`"${file.name}" exceeds the 50 MB file limit.`);
      continue;
    }
    if (totalBytes + file.size > FILE_UPLOAD_POLICY.maxTotalOrderBytes) {
      rejectedReasons.push(`Adding "${file.name}" would exceed the 150 MB combined order limit.`);
      continue;
    }
    count += 1;
    totalBytes += file.size;
    accepted.push({ file, mimeType });
  }

  return { accepted, rejectedReasons };
}

/**
 * Validates the complete upload manifest against shared InitUploadSessionSchema before network calls.
 */
export function validateCustomerOrderForm(input: {
  customerName: string;
  printInstructions: string;
  expiryHours: FileExpiryHours;
  downloadAuthorized?: boolean;
  idempotencyKey: string;
  files: UploadManifestFileInput[];
}) {
  return validateWithSchema<InitUploadSessionInput>(
    InitUploadSessionSchema,
    input,
    'Please review your name and selected files before sending.',
  );
}

/** Formats concise retention/scan banner copy for the customer tracking page. */
export function describeTrackingStatusBanner(
  expiresAtIso: string,
  countdown: string,
  isExpired: boolean,
  hasPendingScan: boolean,
): string {
  const formatted = formatLocalDateTime(expiresAtIso);
  if (isExpired) return `Files expired on ${formatted} and are removed automatically.`;
  if (hasPendingScan) {
    return `Request received. Files are queued for security verification and auto-delete in ${countdown} (${formatted}).`;
  }
  return `Files auto-delete in ${countdown} (${formatted}).`;
}

export function getTrackingFileToneClass(scanStatus: AssetScanStatus): string | undefined {
  if (scanStatus === 'INFECTED' || scanStatus === 'FAILED')
    return 'font-medium text-[var(--color-danger)]';
  return isAssetReadyForAccess(scanStatus) ? 'text-[var(--color-success)]' : undefined;
}

export function getTrackingStepClassName(done: boolean, current: boolean): string {
  if (current) {
    return 'border-[var(--color-accent)] bg-[var(--color-accent-subtle)] font-semibold text-[var(--color-accent)]';
  }
  if (done) {
    return 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] font-medium text-[var(--color-success)]';
  }
  return 'border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]';
}
