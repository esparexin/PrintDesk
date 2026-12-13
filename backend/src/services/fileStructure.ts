import type { TargetV1FileExtension } from '@printdesk/contracts';
import { detectImageExtensionFromBytes, verifyFileMagicHeader } from './fileSignature.js';
import {
  validateBmpStructure,
  validateGifStructure,
  validateIsoBmffStructure,
  validateJpegStructure,
  validatePngStructure,
  validateTiffStructure,
  validateWebpStructure,
  type FileStructureValidationInput,
  type FileStructureValidationResult,
} from './imageStructure.js';

export type { FileStructureValidationInput, FileStructureValidationResult };

function validatePdfStructure(input: FileStructureValidationInput): FileStructureValidationResult {
  if (input.totalSizeBytes < 67) {
    return { valid: false, reason: 'Malformed or truncated PDF file' };
  }
  const headText = Buffer.from(input.headBytes).toString('latin1');
  const tailText = Buffer.from(input.tailBytes).toString('latin1');
  const eofWindow = tailText.slice(Math.max(0, tailText.length - 1024));
  if (!eofWindow.includes('%%EOF')) {
    return { valid: false, reason: 'Malformed PDF: missing EOF marker' };
  }
  const xrefMatch = /startxref\s+(\d+)/.exec(tailText);
  if (!xrefMatch || Number(xrefMatch[1]) >= input.totalSizeBytes) {
    return { valid: false, reason: 'Malformed PDF: invalid cross-reference offset' };
  }
  if (!/(?:\d+\s+\d+\s+obj\b|endobj\b|\/Root\b)/.test(`${headText}\n${tailText}`)) {
    return { valid: false, reason: 'Malformed PDF: missing document object structure' };
  }
  return { valid: true };
}

const STRUCTURE_VALIDATORS: Record<
  TargetV1FileExtension,
  (input: FileStructureValidationInput) => FileStructureValidationResult
> = {
  pdf: validatePdfStructure,
  jpg: validateJpegStructure,
  jpeg: validateJpegStructure,
  jfif: validateJpegStructure,
  png: validatePngStructure,
  webp: validateWebpStructure,
  gif: validateGifStructure,
  bmp: validateBmpStructure,
  tiff: validateTiffStructure,
  tif: validateTiffStructure,
  avif: validateIsoBmffStructure,
  heic: validateIsoBmffStructure,
  heif: validateIsoBmffStructure,
};

/**
 * Enforces magic signature, active-content rejection, and format-specific structural validation.
 */
export function verifyUploadedFileStructure(
  input: FileStructureValidationInput,
): FileStructureValidationResult {
  const sig = verifyFileMagicHeader(input.headBytes, input.extension);
  if (sig.valid) {
    const res = STRUCTURE_VALIDATORS[input.extension](input);
    return res.valid ? { valid: true, resolvedExtension: input.extension } : res;
  }
  if (input.extension !== 'pdf') {
    const detectedExtension = detectImageExtensionFromBytes(input.headBytes);
    if (detectedExtension) {
      const fallbackRes = STRUCTURE_VALIDATORS[detectedExtension](input);
      return fallbackRes.valid
        ? { valid: true, resolvedExtension: detectedExtension }
        : fallbackRes;
    }
  }
  return sig;
}
