import type { UserRole } from './auth.js';
import {
  isAssetReadyForAccess,
  SUPPORTED_UPLOAD_MIME_TYPES,
  type AssetScanStatus,
  type SupportedUploadMimeType,
} from './formats.js';
import { canRolePerform } from './operatorNavigation.js';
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

/** Returns true when an order file is a validated/clean, unexpired image supported by the photo editor. */
export function isOrderFileEditable(
  file: { mimeType: SupportedUploadMimeType; scanStatus: AssetScanStatus },
  orderExpired: boolean,
): boolean {
  return (
    !orderExpired &&
    isAssetReadyForAccess(file.scanStatus) &&
    file.mimeType !== 'application/pdf' &&
    PREVIEWABLE_IMAGE_SET.has(file.mimeType)
  );
}

/** Returns true when an order file can be opened in the protected browser preview viewer. */
export function isOrderFileOpenable(
  file: { mimeType: SupportedUploadMimeType; scanStatus: AssetScanStatus },
  orderExpired: boolean,
): boolean {
  return (
    !orderExpired &&
    isAssetReadyForAccess(file.scanStatus) &&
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

export interface OrderFileCapabilities {
  canOpen: boolean;
  canEdit: boolean;
  canDownload: boolean;
  canPrint: boolean;
}

export interface OrderFileCapabilityPolicyInput {
  order: {
    downloadAuthorized?: boolean | null;
    expiresAt: string | Date;
    storageCleanupStatus?: StorageCleanupStatus;
  };
  file: {
    mimeType: SupportedUploadMimeType;
    scanStatus: AssetScanStatus;
    deletedAt?: string | Date | null;
  };
  actor?: DownloadAuthorizationActor | undefined;
  nowMs?: number | undefined;
}

function isOrderFileUnavailable(
  order: { expiresAt: string | Date; storageCleanupStatus?: StorageCleanupStatus },
  file: { deletedAt?: string | Date | null },
  nowMs: number,
): boolean {
  if (order.storageCleanupStatus === 'VERIFIED' || file.deletedAt) {
    return true;
  }
  const expiresAtMs =
    typeof order.expiresAt === 'string' ? Date.parse(order.expiresAt) : order.expiresAt.getTime();
  return !Number.isFinite(expiresAtMs) || nowMs >= expiresAtMs;
}

function hasOperatorFileAccess(actor: DownloadAuthorizationActor | undefined): boolean {
  if (!actor) return true;
  return (
    actor.isActiveUser &&
    actor.hasActiveMembership &&
    canRolePerform(actor.role, 'canOperateOrders')
  );
}

/**
 * Canonical V1 customer-authorized file download policy shared across frontend visibility and backend enforcement.
 * Consent stays completely independent of Preview, Edit, and Print eligibility.
 */
export function isOrderFileDownloadAuthorized(input: DownloadAuthorizationPolicyInput): boolean {
  if (input.order.downloadAuthorized !== true) {
    return false;
  }
  const currentMs = input.nowMs ?? Date.now();
  if (isOrderFileUnavailable(input.order, input.file, currentMs)) {
    return false;
  }
  if (!isAssetReadyForAccess(input.file.scanStatus)) {
    return false;
  }
  return hasOperatorFileAccess(input.actor);
}

/**
 * Authoritative SSOT resolver for operator file actions (Open, Edit, Download, Print)
 * across individual file rows, preview viewer headers, and bulk/editor/print entry points.
 */
export function resolveOrderFileCapabilities(
  input: OrderFileCapabilityPolicyInput,
): OrderFileCapabilities {
  const currentMs = input.nowMs ?? Date.now();
  const unavailable =
    isOrderFileUnavailable(input.order, input.file, currentMs) ||
    !hasOperatorFileAccess(input.actor);

  return {
    canOpen: isOrderFileOpenable(input.file, unavailable),
    canEdit: isOrderFileEditable(input.file, unavailable),
    canDownload: Boolean(
      input.actor &&
      isOrderFileDownloadAuthorized({
        order: input.order,
        file: input.file,
        actor: input.actor,
        nowMs: currentMs,
      }),
    ),
    canPrint: isOrderFileNativePrintable(input.file, unavailable),
  };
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
