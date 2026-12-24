const PNG_SIGNATURE_BYTES = [137, 80, 78, 71, 13, 10, 26, 10] as const;
const IHDR_END_OFFSET = 33; // 8-byte PNG signature + 25-byte IHDR chunk

function buildCrc32Table(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}

const CRC32_TABLE = buildCrc32Table();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function hasValidPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < IHDR_END_OFFSET) return false;
  return PNG_SIGNATURE_BYTES.every((sig, idx) => bytes[idx] === sig);
}

/**
 * Injects or replaces the PNG pHYs chunk immediately after IHDR so 300 DPI metadata matches physical print size.
 */
export function injectPngDpiMetadata(pngBytes: Uint8Array, dpi = 300): Uint8Array {
  if (!hasValidPngSignature(pngBytes)) {
    throw new Error('Invalid PNG output stream');
  }
  const ppm = Math.round(dpi / 0.0254);
  const physChunk = new Uint8Array(21);
  const view = new DataView(physChunk.buffer);
  view.setUint32(0, 9, false);
  physChunk[4] = 0x70; // p
  physChunk[5] = 0x48; // H
  physChunk[6] = 0x59; // Y
  physChunk[7] = 0x73; // s
  view.setUint32(8, ppm, false);
  view.setUint32(12, ppm, false);
  physChunk[16] = 1; // meters
  view.setUint32(17, crc32(physChunk.subarray(4, 17)), false);

  const chunks: Uint8Array[] = [pngBytes.subarray(0, IHDR_END_OFFSET), physChunk];
  let offset = IHDR_END_OFFSET;
  while (offset + 12 <= pngBytes.length) {
    const chunkLen = new DataView(pngBytes.buffer, pngBytes.byteOffset + offset, 4).getUint32(
      0,
      false,
    );
    const totalLen = 12 + chunkLen;
    if (offset + totalLen > pngBytes.length) break;
    const isPhys =
      pngBytes[offset + 4] === 0x70 &&
      pngBytes[offset + 5] === 0x48 &&
      pngBytes[offset + 6] === 0x59 &&
      pngBytes[offset + 7] === 0x73;
    if (!isPhys) {
      chunks.push(pngBytes.subarray(offset, offset + totalLen));
    }
    offset += totalLen;
  }

  const totalSize = chunks.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of chunks) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

async function compressZlibDeflate(raw: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer,
  ])
    .stream()
    .pipeThrough(new CompressionStream('deflate'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Extracts opaque RGB byte buffer from RGBA ImageData for lossless PDF Flate embedding.
 */
export function extractRgbBytesFromRgba(rgba: Uint8ClampedArray): Uint8Array {
  const pixelCount = Math.floor(rgba.length / 4);
  const rgb = new Uint8Array(pixelCount * 3);
  for (let i = 0, j = 0; i < pixelCount * 4; i += 4, j += 3) {
    rgb[j] = rgba[i]!;
    rgb[j + 1] = rgba[i + 1]!;
    rgb[j + 2] = rgba[i + 2]!;
  }
  return rgb;
}

/**
 * Builds a valid single-page PDF 1.4 document with exact physical MediaBox dimensions (in PostScript points).
 */
export async function buildSinglePagePdfFromRgb(input: {
  rgbBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
}): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const useFlate = typeof CompressionStream !== 'undefined';
  if (!useFlate) {
    throw new Error('Deflate compression is unavailable in this environment');
  }
  const imageStream = await compressZlibDeflate(input.rgbBytes);
  return assemblePdfDocument({
    imageStream,
    filter: 'FlateDecode',
    widthPx: input.widthPx,
    heightPx: input.heightPx,
    widthPt: input.widthPt,
    heightPt: input.heightPt,
    encoder,
  });
}

/**
 * Fallback single-page PDF 1.4 builder using DCTDecode (JPEG) when CompressionStream is unavailable.
 */
export function buildSinglePagePdfFromJpeg(input: {
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
}): Uint8Array {
  return assemblePdfDocument({
    imageStream: input.jpegBytes,
    filter: 'DCTDecode',
    widthPx: input.widthPx,
    heightPx: input.heightPx,
    widthPt: input.widthPt,
    heightPt: input.heightPt,
    encoder: new TextEncoder(),
  });
}

function assemblePdfDocument(input: {
  imageStream: Uint8Array;
  filter: 'FlateDecode' | 'DCTDecode';
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
  encoder: TextEncoder;
}): Uint8Array {
  const { encoder, widthPt, heightPt, widthPx, heightPx, filter, imageStream } = input;
  const header = new Uint8Array([
    0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
  ]);
  const wPt = widthPt.toFixed(2);
  const hPt = heightPt.toFixed(2);
  const contentBody = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`;

  const obj1 = encoder.encode('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const obj2 = encoder.encode('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  const obj3 = encoder.encode(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );
  const obj4Head = encoder.encode(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${filter} /Length ${imageStream.length} >>\nstream\n`,
  );
  const obj4Tail = encoder.encode('\nendstream\nendobj\n');
  const obj5 = encoder.encode(
    `5 0 obj\n<< /Length ${contentBody.length} >>\nstream\n${contentBody}endstream\nendobj\n`,
  );

  const offsets: number[] = [];
  let cursor = header.length;
  for (const part of [obj1, obj2, obj3]) {
    offsets.push(cursor);
    cursor += part.length;
  }
  offsets.push(cursor);
  cursor += obj4Head.length + imageStream.length + obj4Tail.length;
  offsets.push(cursor);
  cursor += obj5.length;

  const xrefStart = cursor;
  const xrefRows = [
    '0000000000 65535 f \n',
    ...offsets.map((off) => `${String(off).padStart(10, '0')} 00000 n \n`),
  ];
  const trailer = encoder.encode(
    `xref\n0 6\n${xrefRows.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`,
  );

  const parts = [header, obj1, obj2, obj3, obj4Head, imageStream, obj4Tail, obj5, trailer];
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}
