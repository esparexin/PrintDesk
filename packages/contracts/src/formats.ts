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
