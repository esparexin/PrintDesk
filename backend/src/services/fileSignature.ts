import type { TargetV1FileExtension } from '@printdesk/contracts';

const JPEG_PREFIX = [0xff, 0xd8, 0xff] as const;
const PNG_PREFIX = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const PDF_PREFIX = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

const AVIF_BRANDS = new Set(['avif', 'avis']);
const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis']);
const HEIF_BRANDS = new Set(['mif1', 'msf1', 'hevc', 'hevx', 'heic', 'heix']);

function startsWithBytes(bytes: Uint8Array, prefix: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + prefix.length) {
    return false;
  }
  return prefix.every((expected, idx) => bytes[offset + idx] === expected);
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (bytes.length < start + length) {
    return '';
  }
  return Buffer.from(bytes.subarray(start, start + length)).toString('ascii');
}

function isPdfHeader(bytes: Uint8Array): boolean {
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
  return startsWithBytes(bytes, PDF_PREFIX, offset);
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
  if (bytes.length < 12 || readAscii(bytes, 4, 4) !== 'ftyp') {
    return false;
  }
  const majorBrand = readAscii(bytes, 8, 4);
  if (allowedBrands.has(majorBrand)) {
    return true;
  }
  for (let offset = 16; offset + 4 <= bytes.length; offset += 4) {
    if (allowedBrands.has(readAscii(bytes, offset, 4))) {
      return true;
    }
  }
  return false;
}

const SIGNATURE_MATCHERS: Record<TargetV1FileExtension, (bytes: Uint8Array) => boolean> = {
  pdf: isPdfHeader,
  jpg: (b) => startsWithBytes(b, JPEG_PREFIX),
  jpeg: (b) => startsWithBytes(b, JPEG_PREFIX),
  jfif: (b) => startsWithBytes(b, JPEG_PREFIX),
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
 * Verifies actual file header magic bytes against the expected supported V1 format.
 */
export function verifyFileMagicHeader(
  bytes: Uint8Array,
  extension: TargetV1FileExtension,
): { valid: boolean; reason?: string } {
  if (bytes.length === 0) {
    return { valid: false, reason: 'Uploaded file is empty' };
  }
  const matcher = SIGNATURE_MATCHERS[extension];
  if (!matcher(bytes)) {
    return { valid: false, reason: `File contents do not match .${extension} format` };
  }
  return { valid: true };
}
