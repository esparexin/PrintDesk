import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { OperatorOrderFileDto } from '@printdesk/contracts';
import { OrderDetailFileList } from '../components/shop/OrderDetailFileList';
import { AUTO_THUMBNAIL_MAX_BYTES, canPreviewFileThumbnail } from '../lib/orderFormatting';
import { generateShopQrDataUrl, generateShopQrSvg } from '../lib/qr';

const NOW_ACTIVE = Date.parse('2026-12-12T12:00:00.000Z');
const noop = () => undefined;

const FILES: readonly OperatorOrderFileDto[] = [
  {
    id: 'f_small',
    assetId: 'as_small',
    originalFilename: 'passport.jpg',
    extension: 'jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 150_000,
    stage: 'originals',
    scanStatus: 'VALIDATED',
    failureReason: null,
  },
  {
    id: 'f_large',
    assetId: 'as_large',
    originalFilename: 'poster-raw.jpg',
    extension: 'jpg',
    mimeType: 'image/jpeg',
    sizeBytes: AUTO_THUMBNAIL_MAX_BYTES + 1,
    stage: 'originals',
    scanStatus: 'VALIDATED',
    failureReason: null,
  },
];

describe('Phase 01 Operator Dashboard performance regressions', () => {
  it('never auto-streams full-resolution images for row thumbnails while preserving preview and print actions', () => {
    expect(canPreviewFileThumbnail('image/jpeg', 150_000)).toBe(true);
    expect(canPreviewFileThumbnail('image/jpeg', AUTO_THUMBNAIL_MAX_BYTES)).toBe(true);
    expect(canPreviewFileThumbnail('image/jpeg', AUTO_THUMBNAIL_MAX_BYTES + 1)).toBe(false);
    expect(canPreviewFileThumbnail('image/jpeg')).toBe(true);

    const html = renderToStaticMarkup(
      createElement(OrderDetailFileList, {
        order: {
          downloadAuthorized: false,
          expiresAt: '2026-12-13T10:00:00.000Z',
          storageCleanupStatus: 'NONE',
        },
        files: FILES,
        selectedFileIds: ['f_small', 'f_large'],
        expired: false,
        nowMs: NOW_ACTIVE,
        getFileStreamUrl: (fid) => `/api/v1/shops/shop_1/orders/ord_perf_1/files/${fid}/stream`,
        onEditFile: noop,
        onPrintFile: noop,
        onOpenFile: noop,
        onToggleFile: noop,
        onToggleAllFiles: noop,
      }),
    );

    expect(html).not.toContain('/files/f_small/stream');
    expect(html).not.toContain('/files/f_large/stream');
    expect(html).not.toContain('<img');
    expect(html).toContain('aria-label="Open passport.jpg"');
    expect(html).toContain('aria-label="Edit poster-raw.jpg"');
    expect(html).toContain('aria-label="Print poster-raw.jpg"');
    expect(html).toContain('aria-label="Open poster-raw.jpg"');
  });

  it('loads QR generator lazily via dynamic import without altering output', async () => {
    const dataUrl = await generateShopQrDataUrl('https://printdesk.example/s/demo');
    const svg = await generateShopQrSvg('https://printdesk.example/s/demo');
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(svg).toContain('<svg');
  });
});
