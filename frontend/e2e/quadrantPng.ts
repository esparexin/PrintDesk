import type { Page } from '@playwright/test';

function deflateStore(raw: Buffer): Buffer {
  const len = raw.length;
  let s1 = 1;
  let s2 = 0;
  for (const b of raw) {
    s1 = (s1 + b) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const head = Buffer.from([
    0x78,
    0x01,
    0x01,
    len & 0xff,
    (len >> 8) & 0xff,
    ~len & 0xff,
    (~len >> 8) & 0xff,
  ]);
  const adler = Buffer.alloc(4);
  adler.writeUInt32BE(((s2 << 16) | s1) >>> 0, 0);
  return Buffer.concat([head, raw, adler]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const t = Buffer.from(type);
  let c = 0xffffffff;
  for (const byte of Buffer.concat([t, data])) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  const len = Buffer.alloc(4);
  const crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  crc.writeUInt32BE((c ^ 0xffffffff) >>> 0, 0);
  return Buffer.concat([len, t, data, crc]);
}

/** Builds a 4-quadrant (Red/Green/Blue/Yellow) uncompressed RGB PNG for WYSIWYG crop tests. */
function buildQuadrantPng(width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 3);
    for (let x = 0; x < width; x++) {
      const top = y < height / 2;
      const left = x < width / 2;
      const edgeMarker = width > height && x < width / 8 && y > height / 4 && y < height / 2;
      const [r, g, b] = edgeMarker
        ? [230, 40, 220]
        : top
          ? left
            ? [220, 40, 40]
            : [40, 200, 40]
          : left
            ? [40, 80, 220]
            : [230, 200, 40];
      const off = row + 1 + x * 3;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateStore(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Routes `/f_1/stream` to a deterministic 4-quadrant 64x64 PNG. */
export async function mockQuadrantPngStream(page: Page, width = 64, height = 64) {
  await page.route('**/f_1/stream', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: buildQuadrantPng(width, height) }),
  );
}
