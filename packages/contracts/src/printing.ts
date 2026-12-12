import { z } from 'zod';
import {
  SUPPORTED_UPLOAD_MIME_TYPES,
  type AssetScanStatus,
  type SupportedUploadMimeType,
} from './formats.js';

export const PRINT_PAPER_SIZES = ['A4', 'LETTER', 'A5', 'PHOTO_4X6', 'PHOTO_5X7'] as const;
export const PrintPaperSizeSchema = z.enum(PRINT_PAPER_SIZES);
export type PrintPaperSize = z.infer<typeof PrintPaperSizeSchema>;

export const PRINT_PAPER_SPEC: Record<
  PrintPaperSize,
  { widthMm: number; heightMm: number; cssPageSize: string; label: string }
> = {
  A4: { widthMm: 210, heightMm: 297, cssPageSize: 'A4', label: 'A4 (210 × 297 mm)' },
  LETTER: { widthMm: 215.9, heightMm: 279.4, cssPageSize: 'letter', label: 'Letter (8.5 × 11 in)' },
  A5: { widthMm: 148, heightMm: 210, cssPageSize: 'A5', label: 'A5 (148 × 210 mm)' },
  PHOTO_4X6: { widthMm: 101.6, heightMm: 152.4, cssPageSize: '4in 6in', label: '4 × 6 in Photo' },
  PHOTO_5X7: { widthMm: 127, heightMm: 177.8, cssPageSize: '5in 7in', label: '5 × 7 in Photo' },
};

export const PRINT_ORIENTATIONS = ['PORTRAIT', 'LANDSCAPE'] as const;
export const PrintOrientationSchema = z.enum(PRINT_ORIENTATIONS);
export type PrintOrientation = z.infer<typeof PrintOrientationSchema>;

export const PRINT_SCALING_MODES = ['FIT_TO_PAGE', 'ACTUAL_SIZE'] as const;
export const PrintScalingSchema = z.enum(PRINT_SCALING_MODES);
export type PrintScaling = z.infer<typeof PrintScalingSchema>;

export const PRINT_COLOR_MODES = ['COLOR', 'MONOCHROME'] as const;
export const PrintColorModeSchema = z.enum(PRINT_COLOR_MODES);
export type PrintColorMode = z.infer<typeof PrintColorModeSchema>;

export const PRINT_DUPLEX_MODES = ['SINGLE_SIDED', 'DOUBLE_SIDED'] as const;
export const PrintDuplexModeSchema = z.enum(PRINT_DUPLEX_MODES);
export type PrintDuplexMode = z.infer<typeof PrintDuplexModeSchema>;

export const PRINT_POLICY = {
  minCopies: 1,
  maxCopies: 99,
  defaultCopies: 1,
} as const;

export const PrintPreferencesSchema = z.object({
  paperSize: PrintPaperSizeSchema,
  orientation: PrintOrientationSchema,
  scaling: PrintScalingSchema,
  colorMode: PrintColorModeSchema,
  duplex: PrintDuplexModeSchema,
  copies: z.number().int().min(PRINT_POLICY.minCopies).max(PRINT_POLICY.maxCopies),
});
export type PrintPreferences = z.infer<typeof PrintPreferencesSchema>;

export const DEFAULT_PRINT_PREFERENCES: PrintPreferences = {
  paperSize: 'A4',
  orientation: 'PORTRAIT',
  scaling: 'FIT_TO_PAGE',
  colorMode: 'COLOR',
  duplex: 'SINGLE_SIDED',
  copies: PRINT_POLICY.defaultCopies,
};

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

/** Returns true only when an order file is clean, unexpired, and a supported printable format. */
export function isOrderFileEligibleForPrint(
  file: { mimeType: SupportedUploadMimeType; scanStatus: AssetScanStatus },
  orderExpired: boolean,
): boolean {
  return (
    !orderExpired && file.scanStatus === 'CLEAN' && SUPPORTED_PRINT_MIME_SET.has(file.mimeType)
  );
}

/** Returns true when standard browser PDF or image preview is supported without native codecs. */
export function isDirectBrowserPreviewSupported(mimeType: SupportedUploadMimeType): boolean {
  return mimeType === 'application/pdf' || PREVIEWABLE_IMAGE_SET.has(mimeType);
}
