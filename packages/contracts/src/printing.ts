import type { UserRole } from './auth.js';
import {
  isAssetReadyForAccess,
  SUPPORTED_UPLOAD_MIME_TYPES,
  type AssetScanStatus,
  type SupportedUploadMimeType,
} from './formats.js';
import type { StorageCleanupStatus } from './status.js';

export const BROWSER_PREVIEWABLE_IMAGE_MIME_TYPES: readonly SupportedUploadMimeType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/avif',
  'image/gif',
];

const SUPPORTED_PRINT_MIME_SET = new Set<string>(SUPPORTED_UPLOAD_MIME_TYPES);
const PREVIEWABLE_IMAGE_SET = new Set<string>(BROWSER_PREVIEWABLE_IMAGE_MIME_TYPES);

/** Returns true only when an order file is validated/clean, unexpired, and a supported printable format. */
export function isOrderFileEligibleForPrint(
  file: { mimeType: SupportedUploadMimeType; scanStatus: AssetScanStatus },
  orderExpired: boolean,
): boolean {
  return (
    !orderExpired &&
    isAssetReadyForAccess(file.scanStatus) &&
    SUPPORTED_PRINT_MIME_SET.has(file.mimeType)
  );
}

/** Returns true when standard browser PDF or image preview is supported without native codecs. */
export function isDirectBrowserPreviewSupported(mimeType: SupportedUploadMimeType): boolean {
  return mimeType === 'application/pdf' || PREVIEWABLE_IMAGE_SET.has(mimeType);
}

/** Returns true when an order file is validated/clean, unexpired, and natively printable by the browser. */
export function isOrderFileNativePrintable(
  file: { mimeType: SupportedUploadMimeType; scanStatus: AssetScanStatus },
  orderExpired: boolean,
): boolean {
  return (
    isOrderFileEligibleForPrint(file, orderExpired) &&
    isDirectBrowserPreviewSupported(file.mimeType)
  );
}

export interface DownloadAuthorizationActor {
  isActiveUser: boolean;
  hasActiveMembership: boolean;
  role: UserRole | null | undefined;
}

export interface DownloadAuthorizationPolicyInput {
  order: {
    downloadAuthorized?: boolean | null;
    expiresAt: string | Date;
    storageCleanupStatus?: StorageCleanupStatus;
  };
  file: {
    scanStatus: AssetScanStatus;
    deletedAt?: string | Date | null;
  };
  actor?: DownloadAuthorizationActor;
  nowMs?: number;
}

/**
 * Canonical V1 customer-authorized file download policy shared across frontend visibility and backend enforcement.
 * Consent stays completely independent of Preview, Edit, and Print eligibility.
 */
export function isOrderFileDownloadAuthorized(input: DownloadAuthorizationPolicyInput): boolean {
  if (input.order.downloadAuthorized !== true) {
    return false;
  }
  if (input.order.storageCleanupStatus === 'VERIFIED' || input.file.deletedAt) {
    return false;
  }
  if (!isAssetReadyForAccess(input.file.scanStatus)) {
    return false;
  }
  const expiresAtMs =
    typeof input.order.expiresAt === 'string'
      ? Date.parse(input.order.expiresAt)
      : input.order.expiresAt.getTime();
  const currentMs = input.nowMs ?? Date.now();
  if (!Number.isFinite(expiresAtMs) || currentMs >= expiresAtMs) {
    return false;
  }
  if (input.actor) {
    if (!input.actor.isActiveUser || !input.actor.hasActiveMembership) {
      return false;
    }
    if (input.actor.role !== 'OWNER' && input.actor.role !== 'OPERATOR') {
      return false;
    }
  }
  return true;
}

/** Sanitizes an original customer filename for safe local saving and HTTP Content-Disposition headers. */
export function sanitizeDownloadFilename(originalFilename: string): string {
  const leaf = originalFilename.split(/[\\/]/).pop() ?? '';
  const safeChars = Array.from(leaf, (ch) => {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127 || ch === '"' || ch === '\\' || ch === ';' ? '_' : ch;
  }).join('');
  const stripped = safeChars.replace(/^\.+/, '').trim();
  if (!stripped || stripped === '.' || stripped === '..') {
    return 'document';
  }
  return stripped.slice(0, 150);
}
