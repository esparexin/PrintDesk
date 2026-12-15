import { z } from 'zod';

/**
 * Default upload expiry window from upload completion.
 */
export const DEFAULT_FILE_EXPIRY_HOURS = 24 as const;

/**
 * V1 target file extensions approved in product requirements.
 * Individual decoders must still pass security and compatibility verification before activation.
 */
export const TARGET_V1_FILE_EXTENSIONS = [
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'jfif',
  'bmp',
  'avif',
  'heic',
  'heif',
  'tiff',
  'tif',
  'gif',
] as const;

export const TargetV1FileExtensionSchema = z.enum(TARGET_V1_FILE_EXTENSIONS);
export type TargetV1FileExtension = z.infer<typeof TargetV1FileExtensionSchema>;

/**
 * Explicitly deferred file format groups excluded from V1 ingestion.
 */
export const DEFERRED_FILE_FORMAT_GROUPS = [
  'office_documents',
  'camera_raw',
  'design_source_files',
  'archives',
  'executables_and_active_content',
] as const;

/**
 * Permanent order asset stage buckets under shop/order storage paths.
 * Temporary unverified customer uploads stay in a separate staging path before scan promotion.
 */
export const ORDER_ASSET_STAGES = ['originals', 'previews', 'additional', 'outputs'] as const;
export const OrderAssetStageSchema = z.enum(ORDER_ASSET_STAGES);
export type OrderAssetStage = z.infer<typeof OrderAssetStageSchema>;

/**
 * Validation and malware-scan lifecycle status gating operator asset access.
 * VALIDATED indicates server-side format/signature/structural checks passed without external malware scanning.
 * CLEAN is reserved exclusively for assets verified by an active external malware scanner.
 */
export const ASSET_SCAN_STATUSES = [
  'PENDING_SCAN',
  'VALIDATED',
  'CLEAN',
  'INFECTED',
  'FAILED',
] as const;
export const AssetScanStatusSchema = z.enum(ASSET_SCAN_STATUSES);
export type AssetScanStatus = z.infer<typeof AssetScanStatusSchema>;

/**
 * Returns true when an asset has passed its required verification (VALIDATED or malware-scanned CLEAN).
 */
export function isAssetReadyForAccess(scanStatus: AssetScanStatus): boolean {
  return scanStatus === 'VALIDATED' || scanStatus === 'CLEAN';
}

export const FILE_EXPIRY_HOURS_OPTIONS = [1, 6, 24, 48, 72] as const;
export const FileExpiryHoursSchema = z.union([
  z.literal(1),
  z.literal(6),
  z.literal(24),
  z.literal(48),
  z.literal(72),
]);
export type FileExpiryHours = z.infer<typeof FileExpiryHoursSchema>;

export const SUPPORTED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/tiff',
  'image/gif',
] as const;
export const SupportedUploadMimeTypeSchema = z.enum(SUPPORTED_UPLOAD_MIME_TYPES);
export type SupportedUploadMimeType = z.infer<typeof SupportedUploadMimeTypeSchema>;

/**
 * Provider-independent upload sizing, file count, and presigned grant constraints.
 */
export const FILE_UPLOAD_POLICY = {
  minBytes: 1,
  maxFileSizeBytes: 50 * 1024 * 1024,
  maxFilesPerOrder: 20,
  maxTotalOrderBytes: 150 * 1024 * 1024,
  uploadSessionTtlMinutes: 15,
  defaultPresignedUploadTtlSeconds: 120,
  maxPresignedUploadTtlSeconds: 300,
} as const;

/**
 * Canonical MIME types accepted for each supported V1 file extension.
 */
export const EXTENSION_MIME_ALLOWLIST: Record<
  TargetV1FileExtension,
  readonly SupportedUploadMimeType[]
> = {
  pdf: ['application/pdf'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  jfif: ['image/jpeg'],
  png: ['image/png'],
  webp: ['image/webp'],
  bmp: ['image/bmp'],
  avif: ['image/avif'],
  heic: ['image/heic', 'image/heif'],
  heif: ['image/heif', 'image/heic'],
  tiff: ['image/tiff'],
  tif: ['image/tiff'],
  gif: ['image/gif'],
};

/**
 * Verifies that a file extension agrees with the declared or detected MIME type.
 */
export function isExtensionMatchingMimeType(
  extension: TargetV1FileExtension,
  mimeType: SupportedUploadMimeType,
): boolean {
  return EXTENSION_MIME_ALLOWLIST[extension].includes(mimeType);
}

/**
 * Extracts and validates a lowercase extension from an original customer filename.
 */
export function extractSupportedFileExtension(filename: string): TargetV1FileExtension | null {
  const trimmed = filename.trim();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) return null;
  const candidate = trimmed.slice(dotIdx + 1).toLowerCase();
  const parsed = TargetV1FileExtensionSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/**
 * Computes the immutable order expiry timestamp starting from successful upload completion.
 */
export function computeOrderExpiryFromCompletion(
  uploadCompletedAt: Date,
  retentionHours: number = DEFAULT_FILE_EXPIRY_HOURS,
): Date {
  if (Number.isNaN(uploadCompletedAt.getTime())) {
    throw new RangeError('Upload completion timestamp must be valid');
  }
  if (!Number.isFinite(retentionHours) || retentionHours <= 0) {
    throw new RangeError('Retention hours must be positive');
  }
  return new Date(uploadCompletedAt.getTime() + retentionHours * 60 * 60 * 1000);
}

export const REDACTED_CUSTOMER_NAME = 'Expired customer';

export function buildRedactedFilename(extension: TargetV1FileExtension): string {
  return `removed.${extension}`;
}
