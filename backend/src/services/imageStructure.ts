import type { TargetV1FileExtension } from '@printdesk/contracts';
import { readAscii, startsWithBytes } from './fileSignature.js';

export interface FileStructureValidationInput {
  headBytes: Uint8Array;
  tailBytes: Uint8Array;
  totalSizeBytes: number;
  extension: TargetV1FileExtension;
}

export interface FileStructureValidationResult {
  valid: boolean;
  reason?: string;
  resolvedExtension?: TargetV1FileExtension;
}

const PNG_IEND = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82] as const;
const PNG_BIT_DEPTHS = new Set([1, 2, 4, 8, 16]);
const PNG_COLOR_TYPES = new Set([0, 2, 3, 4, 6]);
const BMP_DIB_SIZES = new Set([12, 40, 52, 56, 64, 108, 124]);
const WEBP_CHUNKS = new Set(['VP8 ', 'VP8L', 'VP8X']);

export function containsByteSequence(
  haystack: Uint8Array,
  needle: readonly number[],
  tailWindow = 64,
): boolean {
  const start = Math.max(0, haystack.length - tailWindow);
  for (let i = start; i + needle.length <= haystack.length; i += 1) {
    if (startsWithBytes(haystack, needle, i)) return true;
  }
  return false;
}

export function validatePngStructure(
  input: FileStructureValidationInput,
): FileStructureValidationResult {
  if (input.totalSizeBytes < 45 || input.headBytes.length < 33) {
    return { valid: false, reason: 'Malformed or truncated PNG image' };
  }
  const buf = Buffer.from(input.headBytes);
  if (buf.readUInt32BE(8) !== 13 || readAscii(input.headBytes, 12, 4) !== 'IHDR') {
    return { valid: false, reason: 'Malformed PNG: missing IHDR header chunk' };
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const validMeta =
    width > 0 &&
    height > 0 &&
    width <= 100_000 &&
    height <= 100_000 &&
    PNG_BIT_DEPTHS.has(buf[24] ?? 0) &&
    PNG_COLOR_TYPES.has(buf[25] ?? 255) &&
    buf[26] === 0 &&
    buf[27] === 0 &&
    (buf[28] === 0 || buf[28] === 1);
  if (!validMeta) return { valid: false, reason: 'Malformed PNG: invalid IHDR image metadata' };
  return containsByteSequence(input.tailBytes, PNG_IEND, 32)
    ? { valid: true }
    : { valid: false, reason: 'Malformed PNG: missing IEND trailer chunk' };
}

export function validateJpegStructure(
  input: FileStructureValidationInput,
): FileStructureValidationResult {
  if (input.totalSizeBytes < 16 || input.headBytes.length < 4) {
    return { valid: false, reason: 'Malformed or truncated JPEG image' };
  }
  let pos = 2;
  let markersSeen = 0;
  let headerEndPos = 2;
  let sawEoiInHead = false;
  while (pos + 1 < input.headBytes.length) {
    if (input.headBytes[pos] !== 0xff) break;
    while (pos < input.headBytes.length && input.headBytes[pos] === 0xff) pos += 1;
    if (pos >= input.headBytes.length) break;
    const marker = input.headBytes[pos]!;
    pos += 1;
    if (marker === 0x00) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      markersSeen += 1;
      headerEndPos = pos;
      if (marker === 0xd9) {
        sawEoiInHead = true;
        break;
      }
      continue;
    }
    if (pos + 1 >= input.headBytes.length) break;
    const segLen = (input.headBytes[pos]! << 8) | input.headBytes[pos + 1]!;
    if (segLen < 2) {
      return { valid: false, reason: 'Malformed JPEG: invalid marker segment length' };
    }
    if (pos + segLen > input.totalSizeBytes) {
      return { valid: false, reason: 'Malformed or truncated JPEG image' };
    }
    markersSeen += 1;
    pos += segLen;
    headerEndPos = pos;
    if (marker === 0xda) break;
  }
  if (markersSeen === 0) {
    return { valid: false, reason: 'Malformed JPEG: no valid segment markers found' };
  }
  if (sawEoiInHead) {
    return { valid: true };
  }
  const tailStartOffset =
    input.tailBytes === input.headBytes ? Math.min(headerEndPos, input.tailBytes.length) : 0;
  const eoiWindow =
    tailStartOffset > 0 ? input.tailBytes.subarray(tailStartOffset) : input.tailBytes;
  if (!containsByteSequence(eoiWindow, [0xff, 0xd9], eoiWindow.length)) {
    return { valid: false, reason: 'Malformed JPEG: missing EOI end marker' };
  }
  return { valid: true };
}

export function validateWebpStructure(
  input: FileStructureValidationInput,
): FileStructureValidationResult {
  if (input.totalSizeBytes < 20 || input.headBytes.length < 20) {
    return { valid: false, reason: 'Malformed or truncated WebP image' };
  }
  const buf = Buffer.from(input.headBytes);
  const riffSize = buf.readUInt32LE(4);
  if (
    riffSize < 12 ||
    riffSize + 8 > input.totalSizeBytes + 1 ||
    riffSize + 8 < input.totalSizeBytes - 1
  ) {
    return { valid: false, reason: 'Malformed WebP: invalid RIFF container size' };
  }
  const chunkFourCc = readAscii(input.headBytes, 12, 4);
  const chunkSize = buf.readUInt32LE(16);
  if (!WEBP_CHUNKS.has(chunkFourCc) || chunkSize === 0 || 20 + chunkSize > input.totalSizeBytes) {
    return { valid: false, reason: 'Malformed WebP: invalid image bitstream chunk' };
  }
  return { valid: true };
}

export function validateGifStructure(
  input: FileStructureValidationInput,
): FileStructureValidationResult {
  if (input.totalSizeBytes < 14 || input.headBytes.length < 13) {
    return { valid: false, reason: 'Malformed or truncated GIF image' };
  }
  const buf = Buffer.from(input.headBytes);
  if (buf.readUInt16LE(6) === 0 || buf.readUInt16LE(8) === 0) {
    return { valid: false, reason: 'Malformed GIF: invalid image dimensions' };
  }
  return input.tailBytes[input.tailBytes.length - 1] === 0x3b
    ? { valid: true }
    : { valid: false, reason: 'Malformed GIF: missing trailer byte' };
}

export function validateBmpStructure(
  input: FileStructureValidationInput,
): FileStructureValidationResult {
  if (input.totalSizeBytes < 26 || input.headBytes.length < 26) {
    return { valid: false, reason: 'Malformed or truncated BMP image' };
  }
  const buf = Buffer.from(input.headBytes);
  const [bfSize, bfOffBits, dibSize] = [
    buf.readUInt32LE(2),
    buf.readUInt32LE(10),
    buf.readUInt32LE(14),
  ];
  const invalidBounds =
    bfSize < 26 ||
    bfSize > input.totalSizeBytes ||
    bfOffBits < 26 ||
    bfOffBits > input.totalSizeBytes ||
    !BMP_DIB_SIZES.has(dibSize) ||
    14 + dibSize > bfOffBits;
  if (invalidBounds)
    return { valid: false, reason: 'Malformed BMP: invalid file or DIB header bounds' };
  const width = dibSize === 12 ? buf.readUInt16LE(18) : buf.readInt32LE(18);
  const height = dibSize === 12 ? buf.readUInt16LE(20) : buf.readInt32LE(22);
  return width > 0 && height !== 0
    ? { valid: true }
    : { valid: false, reason: 'Malformed BMP: invalid image dimensions' };
}

export function validateTiffStructure(
  input: FileStructureValidationInput,
): FileStructureValidationResult {
  if (input.totalSizeBytes < 26 || input.headBytes.length < 16) {
    return { valid: false, reason: 'Malformed or truncated TIFF image' };
  }
  const buf = Buffer.from(input.headBytes);
  const le = input.headBytes[0] === 0x49;
  const version = le ? buf.readUInt16LE(2) : buf.readUInt16BE(2);
  if (version === 42) {
    const ifdOffset = le ? buf.readUInt32LE(4) : buf.readUInt32BE(4);
    return ifdOffset >= 8 && ifdOffset <= input.totalSizeBytes - 6
      ? { valid: true }
      : { valid: false, reason: 'Malformed TIFF: invalid IFD offset' };
  }
  if (version === 43) {
    const offsetSize = le ? buf.readUInt16LE(4) : buf.readUInt16BE(4);
    const reserved = le ? buf.readUInt16LE(6) : buf.readUInt16BE(6);
    const ifdOffset = Number(le ? buf.readBigUInt64LE(8) : buf.readBigUInt64BE(8));
    return offsetSize === 8 && reserved === 0 && ifdOffset >= 16 && ifdOffset < input.totalSizeBytes
      ? { valid: true }
      : { valid: false, reason: 'Malformed BigTIFF: invalid IFD header' };
  }
  return { valid: false, reason: 'Malformed TIFF: unsupported header version' };
}

export function validateIsoBmffStructure(
  input: FileStructureValidationInput,
): FileStructureValidationResult {
  if (input.totalSizeBytes < 24 || input.headBytes.length < 24) {
    return { valid: false, reason: 'Malformed or truncated HEIF/AVIF image' };
  }
  const buf = Buffer.from(input.headBytes);
  const ftypSize = buf.readUInt32BE(0);
  if (ftypSize < 16 || ftypSize + 8 > input.totalSizeBytes) {
    return { valid: false, reason: 'Malformed HEIF/AVIF: missing container boxes after ftyp' };
  }
  if (ftypSize + 8 <= input.headBytes.length) {
    const nextSize = buf.readUInt32BE(ftypSize);
    const nextType = readAscii(input.headBytes, ftypSize + 4, 4);
    if (!/^[\x20-\x7e]{4}$/.test(nextType)) {
      return { valid: false, reason: 'Malformed HEIF/AVIF: invalid container box type' };
    }
    if (
      nextSize !== 0 &&
      nextSize !== 1 &&
      (nextSize < 8 || nextSize > input.totalSizeBytes - ftypSize)
    ) {
      return { valid: false, reason: 'Malformed HEIF/AVIF: invalid container box size' };
    }
  }
  return { valid: true };
}
