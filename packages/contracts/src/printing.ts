import {
  isAssetReadyForAccess,
  SUPPORTED_UPLOAD_MIME_TYPES,
  type AssetScanStatus,
  type SupportedUploadMimeType,
} from './formats.js';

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
