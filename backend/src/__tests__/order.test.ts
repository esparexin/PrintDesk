import {
  type CreateOrderResponse,
  type InitUploadSessionResponse,
  type PublicOrderTrackingDto,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { invokeApp } from './httpHelper.js';
import { createOrderTestHarness, MAGIC_HEADERS, makeSingleFileInitBody } from './orderHarness.js';

describe('Phase 06C customer upload init, validation, and print request creation', () => {
  it('supports multi-format multi-file uploads, duplicate filenames, and per-shop PD-1001 counters', async () => {
    const h = createOrderTestHarness();
    await h.createShop('Sri Lakshmi Xerox', 'sri-lakshmi');
    await h.createShop('Sai Digital Prints', 'sai-digital');

    const initA = await invokeApp(h.app, 'POST', '/api/v1/public/shops/sri-lakshmi/uploads/init', {
      body: {
        customerName: 'Kalyan',
        printInstructions: 'Color single side',
        idempotencyKey: 'idem_init_shop_a_0001',
        files: [
          {
            clientFileId: 'c1',
            originalFilename: 'photo.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 2048,
          },
          {
            clientFileId: 'c2',
            originalFilename: 'photo.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 4096,
          },
          {
            clientFileId: 'c3',
            originalFilename: 'notes.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 8192,
          },
          {
            clientFileId: 'c4',
            originalFilename: 'id.png',
            mimeType: 'image/png',
            sizeBytes: 1024,
          },
          {
            clientFileId: 'c5',
            originalFilename: 'hero.webp',
            mimeType: 'image/webp',
            sizeBytes: 1024,
          },
          {
            clientFileId: 'c6',
            originalFilename: 'banner.avif',
            mimeType: 'image/avif',
            sizeBytes: 1024,
          },
          {
            clientFileId: 'c7',
            originalFilename: 'iphone.heic',
            mimeType: 'image/heic',
            sizeBytes: 1024,
          },
        ],
      },
    });
    expect(initA.status).toBe(200);
    expect(initA.headers['cache-control']).toContain('no-store');
    expect(initA.headers['x-robots-tag']).toContain('noindex');
    const sessionA = initA.json<InitUploadSessionResponse>();
    expect(sessionA.grants).toHaveLength(7);

    const headersById = new Map<string, { hdr: Uint8Array; len: number }>([
      ['c1', { hdr: MAGIC_HEADERS.jpg, len: 2048 }],
      ['c2', { hdr: MAGIC_HEADERS.jpg, len: 4096 }],
      ['c3', { hdr: MAGIC_HEADERS.pdf, len: 8192 }],
      ['c4', { hdr: MAGIC_HEADERS.png, len: 1024 }],
      ['c5', { hdr: MAGIC_HEADERS.webp, len: 1024 }],
      ['c6', { hdr: MAGIC_HEADERS.avif, len: 1024 }],
      ['c7', { hdr: MAGIC_HEADERS.heic, len: 1024 }],
    ]);
    for (const grant of sessionA.grants) {
      const spec = headersById.get(grant.clientFileId);
      if (spec) h.putMockUploadFromUrl(grant.uploadUrl, spec.hdr, spec.len, grant.clientFileId);
    }

    const orderA = await invokeApp(h.app, 'POST', '/api/v1/public/shops/sri-lakshmi/orders', {
      body: {
        uploadSessionId: sessionA.uploadSessionId,
        idempotencyKey: 'idem_commit_shop_a_0001',
      },
    });
    expect(orderA.status).toBe(201);
    const createdA = orderA.json<CreateOrderResponse>();
    expect(createdA.orderNumber).toBe('PD-1001');
    expect(createdA.filesCount).toBe(7);
    expect(createdA.expiresAt).toBe('2026-12-13T10:00:00.000Z');
    expect(h.orderStore.cleanupJobs).toHaveLength(1);

    const trackedA = await invokeApp(
      h.app,
      'GET',
      `/api/v1/public/orders/${createdA.trackingToken}`,
    );
    expect(trackedA.status).toBe(200);
    const dto = trackedA.json<PublicOrderTrackingDto>();
    expect(dto.files.slice(0, 2).map((f) => f.originalFilename)).toEqual([
      'photo.jpg',
      'photo.jpg',
    ]);
    expect(dto.files[0]?.scanStatus).toBe('VALIDATED');
    expect(dto.files.every((f) => f.scanStatus === 'VALIDATED')).toBe(true);

    const initB = await invokeApp(h.app, 'POST', '/api/v1/public/shops/sai-digital/uploads/init', {
      body: makeSingleFileInitBody('idem_init_shop_b_0001', {
        customerName: 'Sita',
        expiryHours: 6,
        filename: 'a.gif',
        mimeType: 'image/gif',
        sizeBytes: 512,
      }),
    });
    const sessionB = initB.json<InitUploadSessionResponse>();
    h.putMockUploadFromUrl(sessionB.grants[0]!.uploadUrl, MAGIC_HEADERS.gif, 512, 'b1');
    const orderB = await invokeApp(h.app, 'POST', '/api/v1/public/shops/sai-digital/orders', {
      body: {
        uploadSessionId: sessionB.uploadSessionId,
        idempotencyKey: 'idem_commit_shop_b_0001',
      },
    });
    expect(orderB.status).toBe(201);
    expect(orderB.json<CreateOrderResponse>().orderNumber).toBe('PD-1001');
    expect(orderB.json<CreateOrderResponse>().expiresAt).toBe('2026-12-12T16:00:00.000Z');
  });

  it('rejects 21 files, MIME mismatch, inactive shops, missing or spoofed S3 objects, cross-shop sessions, and expired sessions', async () => {
    const h = createOrderTestHarness();
    await h.createShop('Active Shop', 'active-shop', true);
    await h.createShop('Other Shop', 'other-shop', true);
    await h.createShop('Paused Shop', 'paused-shop', false);

    const pausedRes = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/paused-shop/uploads/init',
      {
        body: makeSingleFileInitBody('idem_paused_test_1234'),
      },
    );
    expect(pausedRes.status).toBe(404);

    const tooManyRes = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/active-shop/uploads/init',
      {
        body: {
          customerName: 'Ravi',
          idempotencyKey: 'idem_21_files_test_12',
          files: Array.from({ length: 21 }, (_, idx) => ({
            clientFileId: `c${idx}`,
            originalFilename: 'a.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 1024,
          })),
        },
      },
    );
    expect(tooManyRes.status).toBe(400);

    const mismatchRes = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/active-shop/uploads/init',
      { body: makeSingleFileInitBody('idem_mime_mismatch_1', { mimeType: 'image/jpeg' }) },
    );
    expect(mismatchRes.status).toBe(400);

    const initBad = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/active-shop/uploads/init',
      {
        body: makeSingleFileInitBody('idem_spoof_header_123'),
      },
    );
    const badSess = initBad.json<InitUploadSessionResponse>();

    const missingCommit = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/active-shop/orders',
      {
        body: { uploadSessionId: badSess.uploadSessionId, idempotencyKey: 'idem_missing_obj_1234' },
      },
    );
    expect(missingCommit.status).toBe(404);

    const crossShop = await invokeApp(h.app, 'POST', '/api/v1/public/shops/other-shop/orders', {
      body: { uploadSessionId: badSess.uploadSessionId, idempotencyKey: 'idem_cross_shop_1234' },
    });
    expect(crossShop.status).toBe(404);

    h.putMockUploadFromUrl(badSess.grants[0]!.uploadUrl, new Uint8Array(0), 0, 'zero');
    const zeroCommit = await invokeApp(h.app, 'POST', '/api/v1/public/shops/active-shop/orders', {
      body: { uploadSessionId: badSess.uploadSessionId, idempotencyKey: 'idem_zero_bytes_1234' },
    });
    expect(zeroCommit.status).toBe(400);

    h.putMockUploadFromUrl(
      badSess.grants[0]!.uploadUrl,
      MAGIC_HEADERS.pdf,
      50 * 1024 * 1024 + 1,
      'big',
    );
    const oversizeCommit = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/active-shop/orders',
      {
        body: { uploadSessionId: badSess.uploadSessionId, idempotencyKey: 'idem_oversize_123456' },
      },
    );
    expect(oversizeCommit.status).toBe(400);

    h.putMockUploadFromUrl(badSess.grants[0]!.uploadUrl, MAGIC_HEADERS.invalidHtml, 512, 'html');
    const spoofCommit = await invokeApp(h.app, 'POST', '/api/v1/public/shops/active-shop/orders', {
      body: { uploadSessionId: badSess.uploadSessionId, idempotencyKey: 'idem_spoof_commit_123' },
    });
    expect(spoofCommit.status).toBe(400);
    expect(h.orderStore.orders).toHaveLength(0);

    h.putMockUploadFromUrl(badSess.grants[0]!.uploadUrl, MAGIC_HEADERS.pdf, 512, 'valid');
    h.advanceMs(16 * 60 * 1000);
    const expiredCommit = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/active-shop/orders',
      {
        body: { uploadSessionId: badSess.uploadSessionId, idempotencyKey: 'idem_expired_sess_12' },
      },
    );
    expect(expiredCommit.status).toBe(409);
  });
});
