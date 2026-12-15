import type { TargetV1FileExtension } from './formats.js';

const JPEG_PREFIX = [0xff, 0xd8, 0xff] as const;
const PNG_PREFIX = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const PDF_PREFIX = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

const AVIF_BRANDS = new Set(['avif', 'avis']);
const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis']);
const HEIF_BRANDS = new Set(['mif1', 'msf1', 'hevc', 'hevx', 'heic', 'heix']);

const DISALLOWED_BINARY_SIGNATURES: ReadonlyArray<{ bytes: readonly number[]; label: string }> = [
  { bytes: [0x4d, 0x5a], label: 'executable (PE/MZ)' },
  { bytes: [0x7f, 0x45, 0x4c, 0x46], label: 'executable (ELF)' },
  { bytes: [0xfe, 0xed, 0xfa, 0xce], label: 'executable (Mach-O)' },
  { bytes: [0xfe, 0xed, 0xfa, 0xcf], label: 'executable (Mach-O)' },
  { bytes: [0xce, 0xfa, 0xed, 0xfe], label: 'executable (Mach-O)' },
  { bytes: [0xcf, 0xfa, 0xed, 0xfe], label: 'executable (Mach-O)' },
  { bytes: [0xca, 0xfe, 0xba, 0xbe], label: 'executable (Mach-O/Java)' },
  { bytes: [0xbe, 0xba, 0xfe, 0xca], label: 'executable (Mach-O)' },
  { bytes: [0x23, 0x21], label: 'script (#!)' },
  { bytes: [0x50, 0x4b, 0x03, 0x04], label: 'archive (ZIP)' },
  { bytes: [0x50, 0x4b, 0x05, 0x06], label: 'archive (ZIP)' },
  { bytes: [0x50, 0x4b, 0x07, 0x08], label: 'archive (ZIP)' },
  { bytes: [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07], label: 'archive (RAR)' },
  { bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], label: 'archive (7z)' },
  { bytes: [0x1f, 0x8b, 0x08], label: 'archive (GZIP)' },
  { bytes: [0x42, 0x5a, 0x68], label: 'archive (BZIP2)' },
  { bytes: [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00], label: 'archive (XZ)' },
  { bytes: [0x28, 0xb5, 0x2f, 0xfd], label: 'archive (Zstd)' },
];

const DISALLOWED_TEXT_PREFIXES = [
  '<!doctype',
  '<html',
  '<script',
  '<svg',
  '<?xml',
  '<?php',
  '<%',
] as const;

const IMAGE_SIGNATURE_CANDIDATES: readonly TargetV1FileExtension[] = [
  'png',
  'jpg',
  'webp',
  'gif',
  'bmp',
  'tiff',
  'avif',
  'heic',
  'heif',
];

export function startsWithBytes(bytes: Uint8Array, prefix: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + prefix.length) return false;
  return prefix.every((expected, idx) => bytes[offset + idx] === expected);
}

export function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (bytes.length < start + length) return '';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i]!);
  }
  return out;
}

function readUInt32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  );
}

function findPdfHeaderOffset(bytes: Uint8Array): number {
  let offset = 0;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    offset = 3;
  }
  while (offset < Math.min(bytes.length, 16)) {
    const b = bytes[offset];
    if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) {
      offset += 1;
      continue;
    }
    break;
  }
  return offset;
}

function isPdfHeader(bytes: Uint8Array): boolean {
  const offset = findPdfHeaderOffset(bytes);
  if (!startsWithBytes(bytes, PDF_PREFIX, offset)) return false;
  const ver = readAscii(bytes, offset + 5, 3);
  return /^[12]\.\d$/.test(ver);
}

function isJpegHeader(bytes: Uint8Array): boolean {
  if (!startsWithBytes(bytes, JPEG_PREFIX)) return false;
  let idx = 3;
  while (idx < bytes.length && bytes[idx] === 0xff) {
    idx += 1;
  }
  const marker = bytes[idx];
  return marker !== undefined && ((marker >= 0xc0 && marker <= 0xfe) || marker === 0x01);
}

function isTiffHeader(bytes: Uint8Array): boolean {
  return (
    startsWithBytes(bytes, [0x49, 0x49, 0x2a, 0x00]) ||
    startsWithBytes(bytes, [0x4d, 0x4d, 0x00, 0x2a]) ||
    startsWithBytes(bytes, [0x49, 0x49, 0x2b, 0x00]) ||
    startsWithBytes(bytes, [0x4d, 0x4d, 0x00, 0x2b])
  );
}

function hasIsoBmffBrand(bytes: Uint8Array, allowedBrands: Set<string>): boolean {
  if (bytes.length < 12 || readAscii(bytes, 4, 4) !== 'ftyp') return false;
  if (allowedBrands.has(readAscii(bytes, 8, 4))) return true;
  const boxEnd = Math.min(bytes.length, readUInt32BE(bytes, 0));
  for (let offset = 16; offset + 4 <= boxEnd; offset += 4) {
    if (allowedBrands.has(readAscii(bytes, offset, 4))) return true;
  }
  return false;
}

/**
 * Rejects disallowed executable, script, markup, and archive magic signatures.
 */
export function detectDisallowedFileSignature(bytes: Uint8Array): string | null {
  for (const sig of DISALLOWED_BINARY_SIGNATURES) {
    if (startsWithBytes(bytes, sig.bytes)) return `Disallowed ${sig.label} file rejected`;
  }
  const offset = findPdfHeaderOffset(bytes);
  const headText = readAscii(bytes, offset, Math.min(bytes.length - offset, 32)).toLowerCase();
  if (DISALLOWED_TEXT_PREFIXES.some((prefix) => headText.startsWith(prefix))) {
    return 'Disallowed script or markup file rejected';
  }
  return null;
}

const SIGNATURE_MATCHERS: Record<TargetV1FileExtension, (bytes: Uint8Array) => boolean> = {
  pdf: isPdfHeader,
  jpg: isJpegHeader,
  jpeg: isJpegHeader,
  jfif: isJpegHeader,
  png: (b) => startsWithBytes(b, PNG_PREFIX),
  gif: (b) => {
    const tag = readAscii(b, 0, 6);
    return tag === 'GIF87a' || tag === 'GIF89a';
  },
  bmp: (b) => b.length >= 14 && b[0] === 0x42 && b[1] === 0x4d,
  webp: (b) => readAscii(b, 0, 4) === 'RIFF' && readAscii(b, 8, 4) === 'WEBP',
  tiff: isTiffHeader,
  tif: isTiffHeader,
  avif: (b) => hasIsoBmffBrand(b, AVIF_BRANDS),
  heic: (b) => hasIsoBmffBrand(b, HEIC_BRANDS),
  heif: (b) => hasIsoBmffBrand(b, HEIF_BRANDS),
};

/**
 * Detects an approved V1 image extension from leading magic bytes, returning null for non-images or disallowed files.
 */
export function detectImageExtensionFromBytes(bytes: Uint8Array): TargetV1FileExtension | null {
  if (bytes.length === 0 || detectDisallowedFileSignature(bytes)) return null;
  for (const ext of IMAGE_SIGNATURE_CANDIDATES) {
    if (SIGNATURE_MATCHERS[ext](bytes)) return ext;
  }
  return null;
}

/**
 * Verifies actual file header magic bytes against the expected supported V1 format.
 */
export function verifyFileMagicHeader(
  bytes: Uint8Array,
  extension: TargetV1FileExtension,
): { valid: boolean; reason?: string } {
  if (bytes.length === 0) {
    return { valid: false, reason: 'Uploaded file is empty' };
  }
  const disallowed = detectDisallowedFileSignature(bytes);
  if (disallowed) {
    return { valid: false, reason: disallowed };
  }
  if (!SIGNATURE_MATCHERS[extension](bytes)) {
    return { valid: false, reason: `File contents do not match .${extension} format` };
  }
  return { valid: true };
}
