import type { TargetV1FileExtension } from '@printdesk/contracts';
import {
  detectImageExtensionFromBytes,
  readAscii,
  verifyFileMagicHeader,
} from './fileSignature.js';
import {
  containsByteSequence,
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

const XMP_HEADER = 'http://ns.adobe.com/xap/1.0/\0';

function extractMotionPhotoTrailingBytes(xmpText: string): number | null {
  if (/MicroVideo\s*(?:=\s*["']1["']|>\s*1\s*<)/.test(xmpText)) {
    const m = /MicroVideoOffset\s*(?:=\s*["'](\d{1,12})["']|>\s*(\d{1,12})\s*<)/.exec(xmpText);
    const val = Number(m?.[1] ?? m?.[2] ?? 0);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }
  if (/MotionPhoto\s*(?:=\s*["']1["']|>\s*1\s*<)/.test(xmpText)) {
    const items = xmpText.split(/<Container:Item\b/i);
    for (let i = 1; i < items.length; i += 1) {
      const chunk = items[i]!.split('</rdf:li>')[0] ?? items[i]!;
      if (!/video\/(?:mp4|quicktime)/i.test(chunk)) continue;
      const lenMatch = /(?:Item:)?Length\s*(?:=\s*["'](\d{1,12})["']|>\s*(\d{1,12})\s*<)/i.exec(
        chunk,
      );
      const val = Number(lenMatch?.[1] ?? lenMatch?.[2] ?? 0);
      if (Number.isSafeInteger(val) && val > 0) return val;
    }
  }
  return null;
}

/**
 * Verifies the JPEG EOI marker right before an appended Motion Photo / MicroVideo trailer declared in XMP.
 */
export async function verifyJpegMotionPhotoEoi(
  readRange: (start: number, end: number) => Promise<Uint8Array>,
  headBytes: Uint8Array,
  totalSizeBytes: number,
): Promise<boolean> {
  let buf = headBytes;
  let baseOffset = 0;
  let pos = 2;
  let reads = 0;

  while (pos + 1 < totalSizeBytes && reads < 8) {
    if (pos < baseOffset || pos + 4 > baseOffset + buf.length) {
      if (pos >= Math.min(totalSizeBytes, 131_072)) break;
      buf = await readRange(pos, Math.min(totalSizeBytes - 1, pos + 8191));
      baseOffset = pos;
      reads += 1;
      if (buf.length < 4) break;
    }
    let rel = pos - baseOffset;
    if (buf[rel] !== 0xff) break;
    while (rel < buf.length && buf[rel] === 0xff) {
      rel += 1;
      pos += 1;
    }
    if (rel >= buf.length) {
      pos -= 1;
      buf = await readRange(pos, Math.min(totalSizeBytes - 1, pos + 8191));
      baseOffset = pos;
      reads += 1;
      if (buf.length < 2) break;
      continue;
    }
    const marker = buf[rel]!;
    pos += 1;
    rel += 1;
    if (marker === 0x00 || marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (rel + 1 >= buf.length) {
      buf = await readRange(pos, Math.min(totalSizeBytes - 1, pos + 8191));
      baseOffset = pos;
      reads += 1;
      rel = 0;
      if (buf.length < 2) break;
    }
    const segLen = (buf[rel]! << 8) | buf[rel + 1]!;
    if (segLen < 2 || pos + segLen > totalSizeBytes) break;

    if (marker === 0xe1 && segLen > XMP_HEADER.length + 2) {
      const xmpPrefixOffset = pos + 2;
      const neededEnd = Math.min(pos + segLen - 1, xmpPrefixOffset + 16_383);
      let xmpSlice: Uint8Array;
      if (xmpPrefixOffset >= baseOffset && neededEnd < baseOffset + buf.length) {
        xmpSlice = buf.subarray(xmpPrefixOffset - baseOffset, neededEnd - baseOffset + 1);
      } else {
        xmpSlice = await readRange(xmpPrefixOffset, Math.min(neededEnd, xmpPrefixOffset + 8191));
        reads += 1;
      }
      if (readAscii(xmpSlice, 0, XMP_HEADER.length) === XMP_HEADER) {
        const trailingBytes = extractMotionPhotoTrailingBytes(
          Buffer.from(xmpSlice).toString('utf8'),
        );
        if (trailingBytes && trailingBytes < totalSizeBytes - 16) {
          const jpegEnd = totalSizeBytes - trailingBytes;
          const eoiSlice = await readRange(
            Math.max(0, jpegEnd - 64),
            Math.min(totalSizeBytes - 1, jpegEnd + 15),
          );
          return containsByteSequence(eoiSlice, [0xff, 0xd9], eoiSlice.length);
        }
      }
    }
    pos += segLen;
  }
  return false;
}

/**
 * Validates file structure and falls back to bounded XMP EOI verification for Motion Photo JPEGs.
 */
export async function verifyStagingFileStructure(
  input: FileStructureValidationInput,
  readRange: (start: number, end: number) => Promise<Uint8Array>,
): Promise<FileStructureValidationResult> {
  const sig = verifyUploadedFileStructure(input);
  if (
    !sig.valid &&
    sig.reason === 'Malformed JPEG: missing EOI end marker' &&
    input.totalSizeBytes > 8192 &&
    (await verifyJpegMotionPhotoEoi(readRange, input.headBytes, input.totalSizeBytes))
  ) {
    return {
      valid: true,
      resolvedExtension:
        input.extension === 'pdf'
          ? input.extension
          : (detectImageExtensionFromBytes(input.headBytes) ?? input.extension),
    };
  }
  return sig;
}
