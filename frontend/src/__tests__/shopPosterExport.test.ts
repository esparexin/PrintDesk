import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSinglePagePdfFromJpeg,
  buildSinglePagePdfFromRgb,
  extractRgbBytesFromRgba,
  injectPngDpiMetadata,
} from '../lib/poster/posterExportEncoders';
import {
  getPosterPaperSpec,
  getPosterTheme,
  POSTER_COPY,
  POSTER_EXPORT_DPI,
  POSTER_EXPORT_FORMATS,
  POSTER_QR_QUIET_ZONE_MODULES,
  POSTER_THEMES,
  POSTER_WHATSAPP_BUBBLE_PATH,
} from '../lib/poster/posterConfig';
import { exportShopPoster, generateShopPosterAsset } from '../lib/poster/posterExporter';
import { generateShopQrMatrix } from '../lib/qr';

const MINIMAL_1X1_PNG = new Uint8Array([
  137,
  80,
  78,
  71,
  13,
  10,
  26,
  10, // PNG signature
  0,
  0,
  0,
  13,
  73,
  72,
  68,
  82, // IHDR length + type
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  1,
  8,
  2,
  0,
  0,
  0, // 1x1 RGB
  144,
  119,
  83,
  222, // CRC
  0,
  0,
  0,
  0,
  73,
  69,
  78,
  68,
  174,
  66,
  96,
  130, // IEND
]);

function findPngPhysChunk(
  pngBytes: Uint8Array,
): { xPpm: number; yPpm: number; unit: number } | null {
  let offset = 8;
  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  while (offset + 12 <= pngBytes.length) {
    const len = view.getUint32(offset, false);
    const type = String.fromCharCode(
      pngBytes[offset + 4]!,
      pngBytes[offset + 5]!,
      pngBytes[offset + 6]!,
      pngBytes[offset + 7]!,
    );
    if (type === 'pHYs' && len === 9) {
      return {
        xPpm: view.getUint32(offset + 8, false),
        yPpm: view.getUint32(offset + 12, false),
        unit: pngBytes[offset + 16]!,
      };
    }
    offset += 12 + len;
  }
  return null;
}

describe('centralized Telugu shop QR poster config and encoders', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defines all four light-paper themes, formats, icons, and finalized Telugu content without PrintDesk branding', () => {
    expect(POSTER_THEMES.map((t) => t.id)).toEqual([
      'blue-green',
      'green-orange',
      'purple-pink',
      'black-white',
    ]);
    for (const theme of POSTER_THEMES) {
      expect(theme.paperBg).toBe('#ffffff');
      expect(theme.qrDark).toBe('#000000');
      expect(theme.qrLight).toBe('#ffffff');
    }
    expect(POSTER_EXPORT_FORMATS.map((f) => f.id)).toEqual(['pdf', 'png']);
    expect(POSTER_WHATSAPP_BUBBLE_PATH.length).toBeGreaterThan(20);
    expect(getPosterTheme('black-white').monochrome).toBe(true);
    expect(getPosterTheme('blue-green').monochrome).toBe(false);
    expect(POSTER_COPY.headline).toBe('ప్రింట్ కావాలా?');
    expect(POSTER_COPY.subtitle).toBe('సులభంగా మీ ఫైల్స్ పంపండి!');
    expect(POSTER_COPY.qrInstruction).toBe('ఇక్కడ స్కాన్ చేసి అప్‌లోడ్ చేయండి');
    expect(POSTER_COPY.noWhatsappText).toBe('అవసరం లేదు!');
    expect(POSTER_COPY.noPhoneText).toBe('నంబర్ షేర్ చేయాల్సిన అవసరం లేదు!');
    expect(POSTER_COPY.poweredBy).toBe('Powered by');
    expect(JSON.stringify(POSTER_COPY)).not.toMatch(/PrintDesk/i);
  });

  it('computes exact A4 and A5 300 DPI pixel and PDF point dimensions from shared presets', () => {
    const a4 = getPosterPaperSpec('a4');
    expect(a4.widthMm).toBe(210);
    expect(a4.heightMm).toBe(297);
    expect(a4.widthPx).toBe(2480);
    expect(a4.heightPx).toBe(3508);
    expect(a4.widthPt).toBe(595.28);
    expect(a4.heightPt).toBe(841.89);

    const a5 = getPosterPaperSpec('a5');
    expect(a5.widthMm).toBe(148);
    expect(a5.heightMm).toBe(210);
    expect(a5.widthPx).toBe(1748);
    expect(a5.heightPx).toBe(2480);
    expect(a5.widthPt).toBe(419.53);
    expect(a5.heightPt).toBe(595.28);
  });

  it('injects 300 DPI pHYs metadata (11811 px/m) into PNG bytes', () => {
    const out = injectPngDpiMetadata(MINIMAL_1X1_PNG, POSTER_EXPORT_DPI);
    const phys = findPngPhysChunk(out);
    expect(phys).toEqual({ xPpm: 11811, yPpm: 11811, unit: 1 });
  });

  it('builds valid single-page Flate and JPEG PDF 1.4 documents with exact MediaBox and xref offsets', async () => {
    const a4 = getPosterPaperSpec('a4');
    const a5 = getPosterPaperSpec('a5');
    const rgb = extractRgbBytesFromRgba(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]));
    expect(Array.from(rgb)).toEqual([255, 255, 255, 0, 0, 0]);

    const pdfBytes = await buildSinglePagePdfFromRgb({
      rgbBytes: rgb,
      widthPx: 2,
      heightPx: 1,
      widthPt: a4.widthPt,
      heightPt: a4.heightPt,
    });
    const text = new TextDecoder('latin1').decode(pdfBytes);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('/MediaBox [0 0 595.28 841.89]');
    expect(text).toContain('/Filter /FlateDecode');
    expect(text).toContain('/Width 2 /Height 1');
    expect(text).toContain('xref\n0 6\n');
    expect(text.endsWith('%%EOF\n')).toBe(true);

    const startxrefMatch = /startxref\n(\d+)\n%%EOF/.exec(text);
    expect(startxrefMatch).not.toBeNull();
    const xrefOffset = Number(startxrefMatch![1]);
    expect(text.slice(xrefOffset, xrefOffset + 4)).toBe('xref');

    const jpegPdf = buildSinglePagePdfFromJpeg({
      jpegBytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
      widthPx: 1,
      heightPx: 1,
      widthPt: a5.widthPt,
      heightPt: a5.heightPt,
    });
    const jpegText = new TextDecoder('latin1').decode(jpegPdf);
    expect(jpegText).toContain('/MediaBox [0 0 419.53 595.28]');
    expect(jpegText).toContain('/Filter /DCTDecode');
  });

  it('generates deterministic QR module matrices with 4-module quiet zone and respects export abort signal', async () => {
    const matrix = await generateShopQrMatrix('https://printdesk.palnadu.dev/s/sunrise-print');
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    expect(matrix.modules.length).toBe(matrix.size * matrix.size);
    expect(POSTER_QR_QUIET_ZONE_MODULES).toBe(4);

    const controller = new AbortController();
    controller.abort();
    await expect(
      exportShopPoster({
        shopName: 'Sunrise Print',
        shopSlug: 'sunrise-print',
        publicUrl: 'https://printdesk.palnadu.dev/s/sunrise-print',
        themeId: 'blue-green',
        paperSize: 'a4',
        format: 'png',
        signal: controller.signal,
      }),
    ).rejects.toThrow('Poster export cancelled.');
    await expect(
      generateShopPosterAsset({
        shopName: 'Sunrise Print',
        shopSlug: 'sunrise-print',
        publicUrl: 'https://printdesk.palnadu.dev/s/sunrise-print',
        themeId: 'blue-green',
        paperSize: 'a4',
        format: 'png',
        signal: controller.signal,
      }),
    ).rejects.toThrow('Poster export cancelled.');
  });
});
