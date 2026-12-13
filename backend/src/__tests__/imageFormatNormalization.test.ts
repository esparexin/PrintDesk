import type { InitUploadSessionResponse } from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { verifyUploadedFileStructure } from '../services/fileStructure.js';
import { createOrderTestHarness, invokeApp, MAGIC_HEADERS } from './orderHarness.js';

describe('V1 image format detection and normalization', () => {
  it('accepts and normalizes valid V1 image formats whose filename extension differs (e.g. JPEG/WebP saved as .png)', async () => {
    const jpegAsPng = verifyUploadedFileStructure({
      headBytes: MAGIC_HEADERS.jpg,
      tailBytes: MAGIC_HEADERS.jpg,
      totalSizeBytes: MAGIC_HEADERS.jpg.length,
      extension: 'png',
    });
    expect(jpegAsPng).toEqual({ valid: true, resolvedExtension: 'jpg' });

    const webpAsPng = verifyUploadedFileStructure({
      headBytes: MAGIC_HEADERS.webp,
      tailBytes: MAGIC_HEADERS.webp,
      totalSizeBytes: MAGIC_HEADERS.webp.length,
      extension: 'png',
    });
    expect(webpAsPng).toEqual({ valid: true, resolvedExtension: 'webp' });

    const h = createOrderTestHarness();
    await h.createShop('Naimisha Xerox', 'naimisha-xerox', true);
    const init = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/naimisha-xerox/uploads/init',
      {
        body: {
          customerName: 'Kalyan',
          printInstructions: '1 copy',
          expiryHours: 24,
          idempotencyKey: 'idem_screenshot_png_12',
          files: [
            {
              clientFileId: 'c1',
              originalFilename: 'Screenshot.png',
              mimeType: 'image/png',
              sizeBytes: MAGIC_HEADERS.jpg.length,
            },
          ],
        },
      },
    );
    expect(init.status).toBe(200);
    const sess = init.json<InitUploadSessionResponse>();
    h.putMockUploadFromUrl(
      sess.grants[0]!.uploadUrl,
      MAGIC_HEADERS.jpg,
      MAGIC_HEADERS.jpg.length,
      'etag_jpg_as_png',
    );
    const created = await invokeApp(h.app, 'POST', '/api/v1/public/shops/naimisha-xerox/orders', {
      body: { uploadSessionId: sess.uploadSessionId, idempotencyKey: 'idem_commit_jpg_png_12' },
    });
    expect(created.status).toBe(201);
    expect(h.orderStore.orders[0]?.files[0]).toMatchObject({
      originalFilename: 'Screenshot.png',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      scanStatus: 'VALIDATED',
    });
  });
});
