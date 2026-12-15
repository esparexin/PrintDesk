import type { InitUploadSessionResponse } from '@printdesk/contracts';
import { describe, expect, it, vi } from 'vitest';
import { buildTemporaryUploadKey, type OrderStorageAdapter } from '@printdesk/server-core';
import { verifyUploadedFileStructure } from '../services/fileStructure.js';
import { verifyStagingFilesForOrder } from '../services/orderVerification.js';
import {
  createOrderTestHarness,
  invokeApp,
  MAGIC_HEADERS,
  makeSingleFileInitBody,
} from './orderHarness.js';

describe('V1 file signature and structural validation policy', () => {
  it('accepts structurally valid PDF and all approved V1 image formats', () => {
    const validCases = [
      ['pdf', MAGIC_HEADERS.pdf],
      ['jpg', MAGIC_HEADERS.jpg],
      ['jpeg', MAGIC_HEADERS.jpg],
      ['jfif', MAGIC_HEADERS.jpg],
      ['png', MAGIC_HEADERS.png],
      ['webp', MAGIC_HEADERS.webp],
      ['gif', MAGIC_HEADERS.gif],
      ['bmp', MAGIC_HEADERS.bmp],
      ['tiff', MAGIC_HEADERS.tiff],
      ['tif', MAGIC_HEADERS.tiff],
      ['avif', MAGIC_HEADERS.avif],
      ['heic', MAGIC_HEADERS.heic],
      ['heif', MAGIC_HEADERS.heic],
    ] as const;

    for (const [extension, bytes] of validCases) {
      const res = verifyUploadedFileStructure({
        headBytes: bytes,
        tailBytes: bytes,
        totalSizeBytes: bytes.length,
        extension,
      });
      expect(res.valid, `Expected .${extension} to pass: ${res.reason ?? ''}`).toBe(true);
    }
  });

  it('rejects executables, scripts, archives, signature mismatches, and malformed structures', () => {
    const rejectedCases: Array<{
      label: string;
      extension: 'pdf' | 'jpg' | 'png' | 'webp' | 'gif' | 'bmp' | 'tiff' | 'avif' | 'heic';
      bytes: Uint8Array;
      totalSizeBytes?: number;
    }> = [
      {
        label: 'PE executable as pdf',
        extension: 'pdf',
        bytes: MAGIC_HEADERS.executableMz,
        totalSizeBytes: 512,
      },
      {
        label: 'ELF executable as jpg',
        extension: 'jpg',
        bytes: Uint8Array.from([0x7f, 0x45, 0x4c, 0x46, 0x02]),
        totalSizeBytes: 512,
      },
      {
        label: 'Shebang script as png',
        extension: 'png',
        bytes: Buffer.from('#!/bin/sh\necho hi', 'ascii'),
        totalSizeBytes: 512,
      },
      {
        label: 'HTML/script as pdf',
        extension: 'pdf',
        bytes: MAGIC_HEADERS.invalidHtml,
        totalSizeBytes: 512,
      },
      {
        label: 'SVG as png',
        extension: 'png',
        bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>', 'ascii'),
        totalSizeBytes: 512,
      },
      {
        label: 'ZIP/DOCX archive as pdf',
        extension: 'pdf',
        bytes: MAGIC_HEADERS.archiveZip,
        totalSizeBytes: 512,
      },
      {
        label: 'GZIP archive as jpg',
        extension: 'jpg',
        bytes: Uint8Array.from([0x1f, 0x8b, 0x08, 0x00]),
        totalSizeBytes: 512,
      },
      { label: 'PNG bytes disguised as pdf', extension: 'pdf', bytes: MAGIC_HEADERS.png },
      { label: 'PDF bytes disguised as png', extension: 'png', bytes: MAGIC_HEADERS.pdf },
      {
        label: 'Truncated JPEG disguised as png',
        extension: 'png',
        bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]),
        totalSizeBytes: 128,
      },
      {
        label: 'PDF header-only without EOF/xref',
        extension: 'pdf',
        bytes: MAGIC_HEADERS.malformedPdfHeaderOnly,
        totalSizeBytes: 512,
      },
      {
        label: 'PDF without object structure',
        extension: 'pdf',
        bytes: Buffer.from('%PDF-1.7\nstartxref\n0\n%%EOF\n', 'ascii'),
        totalSizeBytes: 120,
      },
      {
        label: 'Truncated PNG without IEND',
        extension: 'png',
        bytes: MAGIC_HEADERS.malformedPngTruncated,
      },
      {
        label: 'Truncated JPEG without EOI',
        extension: 'jpg',
        bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]),
        totalSizeBytes: 128,
      },
      {
        label: 'Corrupt JPEG byte-stuff marker',
        extension: 'jpg',
        bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0x00, 0xff, 0xd9]),
        totalSizeBytes: 64,
      },
      {
        label: 'WebP with mismatched RIFF size',
        extension: 'webp',
        bytes: MAGIC_HEADERS.webp,
        totalSizeBytes: 999,
      },
      {
        label: 'GIF missing trailer',
        extension: 'gif',
        bytes: Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00X', 'ascii'),
      },
      {
        label: 'BMP with zero width',
        extension: 'bmp',
        bytes: Buffer.from(
          'BM\x1a\x00\x00\x00\x00\x00\x00\x00\x1a\x00\x00\x00\x0c\x00\x00\x00\x00\x00\x01\x00\x00\x00\x00\x00',
          'latin1',
        ),
      },
      {
        label: 'TIFF with out-of-bounds IFD offset',
        extension: 'tiff',
        bytes: Uint8Array.from([
          0x49, 0x49, 0x2a, 0x00, 0xff, 0x00, 0x00, 0x00, 0, 0, 0, 0, 0, 0, 0, 0,
        ]),
        totalSizeBytes: 32,
      },
      {
        label: 'HEIC with ftyp box only and no media boxes',
        extension: 'heic',
        bytes: Buffer.from('\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic', 'ascii'),
      },
    ];

    for (const c of rejectedCases) {
      const res = verifyUploadedFileStructure({
        headBytes: c.bytes,
        tailBytes: c.bytes,
        totalSizeBytes: c.totalSizeBytes ?? c.bytes.length,
        extension: c.extension,
      });
      expect(res.valid, `Expected ${c.label} to be rejected`).toBe(false);
    }
  });

  it('rejects executables, archives, and malformed PDFs during order creation and cleans staging', async () => {
    const h = createOrderTestHarness();
    await h.createShop('Strict Shop', 'strict-shop', true);
    const init = await invokeApp(h.app, 'POST', '/api/v1/public/shops/strict-shop/uploads/init', {
      body: makeSingleFileInitBody('idem_strict_reject_1'),
    });
    const sess = init.json<InitUploadSessionResponse>();
    const grantUrl = sess.grants[0]!.uploadUrl;

    for (const [tag, payload] of [
      ['exe', MAGIC_HEADERS.executableMz],
      ['zip', MAGIC_HEADERS.archiveZip],
      ['badpdf', MAGIC_HEADERS.malformedPdfHeaderOnly],
    ] as const) {
      const stagingKey = h.putMockUploadFromUrl(grantUrl, payload, 512, tag);
      const res = await invokeApp(h.app, 'POST', '/api/v1/public/shops/strict-shop/orders', {
        body: { uploadSessionId: sess.uploadSessionId, idempotencyKey: `idem_bad_${tag}_1234` },
      });
      expect(res.status).toBe(400);
      expect(h.s3Objects.has(stagingKey)).toBe(false);
      expect(h.orderStore.orders).toHaveLength(0);
    }
  });

  it('skips redundant tail range read for header-only formats while reading tail on disguised PNGs', async () => {
    const webp20kHead = Uint8Array.from(MAGIC_HEADERS.webp);
    Buffer.from(webp20kHead.buffer).writeUInt32LE(20_000 - 8, 4);
    const readRange = vi.fn(async ({ key }: { key: string }) =>
      key.endsWith('up_webp') ? webp20kHead : MAGIC_HEADERS.png,
    );
    const storage = {
      rootPrefix: 'printdesk/test',
      headOrderAsset: vi.fn(async () => ({
        exists: true,
        size: 20_000,
        eTag: 'e1',
        versionId: 'v1',
      })),
      readStagingByteRange: readRange,
      deleteOrderAsset: vi.fn(async () => ({ verifiedEmpty: true })),
    } as unknown as OrderStorageAdapter;
    const mkSession = (upId: string) => ({
      id: `s_${upId}`,
      shopId: 'shop_1',
      customerName: 'T',
      printInstructions: '',
      expiryHours: 24 as const,
      downloadAuthorized: false,
      status: 'INITIATED' as const,
      initIdempotencyKey: 'i1',
      commitIdempotencyKey: null,
      recoveryTokenCiphertext: null,
      orderId: null,
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
      updatedAt: new Date(),
      expectedFiles: [
        {
          assetId: `as_${upId}`,
          clientFileId: 'c1',
          uploadId: upId,
          originalFilename: 'photo.webp',
          extension: 'webp' as const,
          mimeType: 'image/webp' as const,
          declaredSizeBytes: 20_000,
          stagingKey: buildTemporaryUploadKey('printdesk/test', 'shop_1', 'stg_1', upId),
        },
      ],
    });
    await verifyStagingFilesForOrder(storage, mkSession('up_webp'));
    expect(readRange).toHaveBeenCalledTimes(1);
    readRange.mockClear();
    await verifyStagingFilesForOrder(storage, mkSession('up_disguised'));
    expect(readRange).toHaveBeenCalledTimes(2);
  });
});
