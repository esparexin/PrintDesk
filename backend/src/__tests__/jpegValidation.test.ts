import type { InitUploadSessionResponse } from '@printdesk/contracts';
import {
  buildTemporaryUploadKey,
  type OrderStorageAdapter,
  type UploadSessionRecord,
} from '@printdesk/server-core';
import { describe, expect, it, vi } from 'vitest';
import { verifyUploadedFileStructure } from '../services/fileStructure.js';
import { verifyStagingFilesForOrder } from '../services/orderVerification.js';
import { createOrderTestHarness, invokeApp } from './orderHarness.js';

function seg(marker: number, payload: Buffer): Buffer {
  const len = payload.length + 2;
  return Buffer.concat([Buffer.from([0xff, marker, (len >> 8) & 0xff, len & 0xff]), payload]);
}

function buildJpeg(options: {
  fillPrefix?: boolean;
  exifBytes?: number;
  withThumbnail?: boolean;
  xmp?: string;
  progressive?: boolean;
  trailingBytes?: Buffer;
  scanDataBytes?: number;
}): Buffer {
  const parts: Buffer[] = [Buffer.from(options.fillPrefix ? [0xff, 0xd8, 0xff] : [0xff, 0xd8])];
  parts.push(seg(0xe0, Buffer.from('JFIF\0\x01\x01\x00\x00\x01\x00\x01\x00\x00', 'latin1')));
  if (options.exifBytes || options.withThumbnail) {
    const thumb = options.withThumbnail
      ? Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xd9])
      : Buffer.alloc(0);
    const pad = Buffer.alloc(Math.max(0, (options.exifBytes ?? 32) - thumb.length), 0x45);
    parts.push(seg(0xe1, Buffer.concat([Buffer.from('Exif\0\0MM\x00*', 'latin1'), pad, thumb])));
  }
  if (options.xmp) {
    parts.push(seg(0xe1, Buffer.from(`http://ns.adobe.com/xap/1.0/\0${options.xmp}`, 'utf8')));
  }
  parts.push(seg(options.progressive ? 0xc2 : 0xc0, Buffer.alloc(11, 0x08)));
  parts.push(seg(0xda, Buffer.alloc(8, 0x01)));
  parts.push(Buffer.alloc(options.scanDataBytes ?? 64, 0x11));
  if (options.progressive) {
    parts.push(seg(0xda, Buffer.alloc(6, 0x02)));
    parts.push(Buffer.alloc(32, 0x22));
  }
  parts.push(Buffer.from([0xff, 0xd9]));
  if (options.trailingBytes) parts.push(options.trailingBytes);
  return Buffer.concat(parts);
}

function makeRangeStorage(fullFile: Buffer, extension: 'jpg' | 'jpeg' = 'jpg') {
  const stagingKey = buildTemporaryUploadKey('printdesk/test', 'shop_1', 'stg_1', 'up_jpg_1');
  const storage = {
    rootPrefix: 'printdesk/test',
    headOrderAsset: vi.fn(async () => ({
      exists: true,
      size: fullFile.length,
      eTag: 'et_jpg',
      versionId: 'ver_jpg',
    })),
    readStagingByteRange: vi.fn(async ({ start, end }: { start: number; end: number }) =>
      Uint8Array.from(fullFile.subarray(start, Math.min(fullFile.length, end + 1))),
    ),
    deleteOrderAsset: vi.fn(async () => ({ deletedCount: 1, verifiedEmpty: true })),
  } as unknown as OrderStorageAdapter;
  const now = new Date();
  const session: UploadSessionRecord = {
    id: 'sess_jpg',
    shopId: 'shop_1',
    customerName: 'Asha',
    printInstructions: '',
    expiryHours: 24,
    downloadAuthorized: false,
    status: 'INITIATED',
    expectedFiles: [
      {
        clientFileId: 'c1',
        uploadId: 'up_jpg_1',
        assetId: 'as_jpg_1',
        originalFilename: `CAMERA_PHOTO.${extension.toUpperCase()}`,
        extension,
        mimeType: 'image/jpeg',
        declaredSizeBytes: fullFile.length,
        stagingKey,
      },
    ],
    initIdempotencyKey: 'init_jpg_1234567890',
    commitIdempotencyKey: null,
    recoveryTokenCiphertext: null,
    orderId: null,
    expiresAt: new Date(now.getTime() + 60_000),
    createdAt: now,
    updatedAt: now,
  };
  return { storage, session };
}

describe('JPEG validation across baseline, progressive, EXIF, padding, and Motion Photos', () => {
  it('accepts baseline, progressive, fill-byte, EXIF thumbnail, and trailing-padded JPEGs', async () => {
    const validBuffers = [
      buildJpeg({ scanDataBytes: 120 }),
      buildJpeg({ progressive: true, scanDataBytes: 9000 }),
      buildJpeg({ fillPrefix: true, scanDataBytes: 120 }),
      buildJpeg({ withThumbnail: true, exifBytes: 400, scanDataBytes: 120 }),
      buildJpeg({ withThumbnail: true, exifBytes: 12_000, scanDataBytes: 9000 }),
      buildJpeg({ scanDataBytes: 9000, trailingBytes: Buffer.alloc(1500, 0x00) }),
    ];

    for (const buf of validBuffers) {
      const head = buf.subarray(0, Math.min(buf.length, 8192));
      const tail = buf.length <= 8192 ? head : buf.subarray(buf.length - 8192);
      const res = verifyUploadedFileStructure({
        headBytes: head,
        tailBytes: tail,
        totalSizeBytes: buf.length,
        extension: 'jpg',
      });
      expect(res.valid, res.reason).toBe(true);
    }

    const mp4 = Buffer.concat([
      Buffer.from('\x00\x00\x00\x18ftypmp42', 'latin1'),
      Buffer.alloc(24_000, 0x55),
    ]);
    const microVideoJpg = buildJpeg({
      exifBytes: 10_000,
      withThumbnail: true,
      xmp: `<x:xmpmeta GCamera:MicroVideo="1" GCamera:MicroVideoOffset="${mp4.length}"/>`,
      scanDataBytes: 10_000,
      trailingBytes: mp4,
    });
    const motionPhotoJpg = buildJpeg({
      xmp: `<x:xmpmeta GCamera:MotionPhoto="1"><Container:Directory><Container:Item Item:Mime="video/mp4" Item:Length="${mp4.length}"/></Container:Directory></x:xmpmeta>`,
      scanDataBytes: 10_000,
      trailingBytes: mp4,
    });

    for (const fullFile of [microVideoJpg, motionPhotoJpg]) {
      const { storage, session } = makeRangeStorage(fullFile, 'jpeg');
      const verified = await verifyStagingFilesForOrder(storage, session);
      expect(verified).toHaveLength(1);
      expect(verified[0]?.expected.mimeType).toBe('image/jpeg');
    }
  });

  it('rejects truncated JPEGs with embedded EXIF thumbnails and spoofed Motion Photo offsets', async () => {
    const truncatedMidExif = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      seg(0xe1, Buffer.alloc(12_000, 0x45)),
    ]).subarray(0, 2000);
    // Inject thumbnail FF D9 inside truncated EXIF
    truncatedMidExif[1800] = 0xff;
    truncatedMidExif[1801] = 0xd9;
    expect(
      verifyUploadedFileStructure({
        headBytes: truncatedMidExif,
        tailBytes: truncatedMidExif,
        totalSizeBytes: truncatedMidExif.length,
        extension: 'jpg',
      }).valid,
    ).toBe(false);

    const fakeMp4 = Buffer.alloc(20_000, 0x55);
    const fakeMotion = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      seg(
        0xe1,
        Buffer.from(
          `http://ns.adobe.com/xap/1.0/\0<x:xmpmeta GCamera:MotionPhoto="1"><Container:Item Item:Mime="video/mp4" Item:Length="${fakeMp4.length}"/></Container:xmpmeta>`,
          'utf8',
        ),
      ),
      seg(0xda, Buffer.alloc(8, 0x01)),
      Buffer.alloc(10_000, 0x11),
      fakeMp4,
    ]);
    const { storage, session } = makeRangeStorage(fakeMotion, 'jpg');
    await expect(verifyStagingFilesForOrder(storage, session)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });

  it('commits uppercase .JPG upload end-to-end and fails gracefully on empty S3 range reads', async () => {
    const jpg = buildJpeg({ withThumbnail: true, scanDataBytes: 512 });
    const h = createOrderTestHarness();
    await h.createShop('Photo Print', 'photo-print', true);
    const init = await invokeApp(h.app, 'POST', '/api/v1/public/shops/photo-print/uploads/init', {
      body: {
        customerName: 'Kalyan',
        idempotencyKey: 'idem_jpg_uppercase_01',
        files: [
          {
            clientFileId: 'c1',
            originalFilename: 'IMG_001.JPG',
            mimeType: 'image/jpeg',
            sizeBytes: jpg.length,
          },
        ],
      },
    });
    expect(init.status).toBe(200);
    const sess = init.json<InitUploadSessionResponse>();
    h.putMockUploadFromUrl(sess.grants[0]!.uploadUrl, jpg, jpg.length, 'etag_real_jpg');
    const created = await invokeApp(h.app, 'POST', '/api/v1/public/shops/photo-print/orders', {
      body: { uploadSessionId: sess.uploadSessionId, idempotencyKey: 'idem_jpg_commit_01' },
    });
    expect(created.status).toBe(201);

    const { storage, session } = makeRangeStorage(jpg, 'jpg');
    vi.spyOn(storage, 'readStagingByteRange').mockResolvedValue(new Uint8Array(0));
    await expect(verifyStagingFilesForOrder(storage, session)).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      statusCode: 503,
    });
  });
});
