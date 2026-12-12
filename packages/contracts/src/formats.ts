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
 * Malware and validation status gating operator asset access.
 */
export const ASSET_SCAN_STATUSES = ['PENDING_SCAN', 'CLEAN', 'INFECTED', 'FAILED'] as const;
export const AssetScanStatusSchema = z.enum(ASSET_SCAN_STATUSES);
export type AssetScanStatus = z.infer<typeof AssetScanStatusSchema>;

/**
 * Provider-independent upload sizing and presigned grant window constraints.
 */
export const FILE_UPLOAD_POLICY = {
  minBytes: 1,
  maxFileSizeBytes: 50 * 1024 * 1024,
  defaultPresignedUploadTtlSeconds: 120,
  maxPresignedUploadTtlSeconds: 300,
} as const;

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
