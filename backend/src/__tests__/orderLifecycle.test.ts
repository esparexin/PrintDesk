import type {
  CreateOrderResponse,
  InitUploadSessionResponse,
  PublicOrderTrackingDto,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import {
  createOrderTestHarness,
  invokeApp,
  MAGIC_HEADERS,
  makeSingleFileInitBody,
} from './orderHarness.js';

describe('Phase 06C order idempotency, tracking privacy, expiry, and shared Wi-Fi abuse defense', () => {
  it('guarantees idempotent retries, single winner on concurrent commits, and mid-commit crash recovery', async () => {
    const h = createOrderTestHarness();
    await h.createShop('Reliable Print', 'reliable-print');

    const initRes = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/reliable-print/uploads/init',
      {
        body: makeSingleFileInitBody('idem_concurrent_init_1', {
          customerName: 'Ananya',
          filename: 'scan.tiff',
          mimeType: 'image/tiff',
          sizeBytes: 2048,
        }),
      },
    );
    const sess = initRes.json<InitUploadSessionResponse>();
    h.putMockUploadFromUrl(sess.grants[0]!.uploadUrl, MAGIC_HEADERS.tiff, 2048, 'tiff');

    const realEnqueue = h.orderStore.persistence.cleanup.enqueueCleanupJobIdempotent;
    let shouldFail = true;
    h.orderStore.persistence.cleanup.enqueueCleanupJobIdempotent = async (input) => {
      if (shouldFail) {
        shouldFail = false;
        throw new Error('Transient MongoDB timeout');
      }
      return realEnqueue(input);
    };

    const failedCommit = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/reliable-print/orders',
      {
        body: { uploadSessionId: sess.uploadSessionId, idempotencyKey: 'idem_commit_recover_1' },
      },
    );
    expect(failedCommit.status).toBe(500);

    const [r1, r2] = await Promise.all([
      invokeApp(h.app, 'POST', '/api/v1/public/shops/reliable-print/orders', {
        body: { uploadSessionId: sess.uploadSessionId, idempotencyKey: 'idem_commit_recover_1' },
      }),
      invokeApp(h.app, 'POST', '/api/v1/public/shops/reliable-print/orders', {
        body: { uploadSessionId: sess.uploadSessionId, idempotencyKey: 'idem_commit_recover_1' },
      }),
    ]);
    const winner = [r1, r2].find((res) => res.status === 201);
    expect(winner).toBeDefined();
    expect(h.orderStore.orders).toHaveLength(1);
    expect(h.orderStore.cleanupJobs).toHaveLength(1);
    const created = winner!.json<CreateOrderResponse>();

    const replay = await invokeApp(h.app, 'POST', '/api/v1/public/shops/reliable-print/orders', {
      body: { uploadSessionId: sess.uploadSessionId, idempotencyKey: 'idem_commit_recover_1' },
    });
    expect(replay.status).toBe(201);
    expect(replay.json<CreateOrderResponse>()).toEqual(created);

    const hijack = await invokeApp(h.app, 'POST', '/api/v1/public/shops/reliable-print/orders', {
      body: { uploadSessionId: sess.uploadSessionId, idempotencyKey: 'idem_other_caller_9999' },
    });
    expect(hijack.status).toBe(409);

    const byOrderNum = await invokeApp(h.app, 'GET', '/api/v1/public/orders/PD-1001');
    expect(byOrderNum.status).toBe(404);
    const trackedRes = await invokeApp(
      h.app,
      'GET',
      `/api/v1/public/orders/${created.trackingToken}`,
    );
    expect(trackedRes.status).toBe(200);
    expect(trackedRes.headers['cache-control']).toContain('no-store');
    expect(trackedRes.headers['x-robots-tag']).toContain('noindex');
    const trackedBody = trackedRes.json<PublicOrderTrackingDto>();
    expect(Object.keys(trackedBody)).not.toContain('customerName');
    expect(JSON.stringify(trackedBody)).not.toContain('staging');

    h.advanceMs(3 * 60 * 60 * 1000);
    const trackedLater = await invokeApp(
      h.app,
      'GET',
      `/api/v1/public/orders/${created.trackingToken}`,
    );
    expect(trackedLater.json<PublicOrderTrackingDto>().expiresAt).toBe(created.expiresAt);
  });

  it('promotes validated V1 files without false CLEAN label, preserves external-scanner gating, and rejects expired assets', async () => {
    const commitBmpOrder = async (
      h: ReturnType<typeof createOrderTestHarness>,
      slug: string,
      keyPrefix: string,
    ) => {
      const shop = await h.createShop(slug, slug);
      const init = await invokeApp(h.app, 'POST', `/api/v1/public/shops/${slug}/uploads/init`, {
        body: makeSingleFileInitBody(`idem_${keyPrefix}_init_0001`, {
          customerName: 'Vikram',
          expiryHours: 1,
          filename: 'page.bmp',
          mimeType: 'image/bmp',
        }),
      });
      const sess = init.json<InitUploadSessionResponse>();
      h.putMockUploadFromUrl(sess.grants[0]!.uploadUrl, MAGIC_HEADERS.bmp, 1024, 'bmp');
      await invokeApp(h.app, 'POST', `/api/v1/public/shops/${slug}/orders`, {
        body: {
          uploadSessionId: sess.uploadSessionId,
          idempotencyKey: `idem_${keyPrefix}_commit01`,
        },
      });
      return { shop, entry: h.orderStore.orders[0]! };
    };

    const v1 = createOrderTestHarness();
    const { shop: v1Shop, entry: v1Order } = await commitBmpOrder(v1, 'val-shop', 'v1');
    const v1File = v1Order.files[0]!;
    expect(v1File).toMatchObject({ scanStatus: 'VALIDATED', stage: 'originals', stagingKey: null });
    expect(v1File.storageKey).toContain(`/orders/${v1Order.order.id}/originals/`);
    const v1Ok = await v1.orderService.assertOrderFileAccessibleForOperator(
      v1Shop.id,
      v1Order.order.id,
      v1File.id,
    );
    expect(v1Ok.id).toBe(v1File.id);
    v1.advanceMs(60 * 60 * 1000);
    await expect(
      v1.orderService.assertOrderFileAccessibleForOperator(v1Shop.id, v1Order.order.id, v1File.id),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });

    const h = createOrderTestHarness({ externalMalwareScanEnabled: true });
    const { shop, entry } = await commitBmpOrder(h, 'gate-shop', 'gd');
    const file = entry.files[0]!;
    expect(file.scanStatus).toBe('PENDING_SCAN');
    const assertForbiddenAccess = () =>
      expect(
        h.orderService.assertOrderFileAccessibleForOperator(shop.id, entry.order.id, file.id),
      ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });

    await assertForbiddenAccess();
    file.scanStatus = 'CLEAN';
    expect(
      (await h.orderService.assertOrderFileAccessibleForOperator(shop.id, entry.order.id, file.id))
        .id,
    ).toBe(file.id);
    h.advanceMs(60 * 60 * 1000);
    await assertForbiddenAccess();
  });

  it('handles shared Wi-Fi bursts, shop session quotas, aggregate >150MB check, feature flag, and S3 outage safely', async () => {
    const h = createOrderTestHarness({
      maxActiveSessionsPerShop: 6,
      orderRateLimits: {
        windowMs: 60_000,
        initMaxRequests: 10,
        createMaxRequests: 10,
        trackMaxRequests: 20,
      },
    });
    await h.createShop('Campus Xerox', 'campus-xerox');

    for (let i = 1; i <= 6; i++) {
      const r = await invokeApp(h.app, 'POST', '/api/v1/public/shops/campus-xerox/uploads/init', {
        body: makeSingleFileInitBody(`idem_wifi_student_000${i}`, { customerName: `Student ${i}` }),
      });
      expect(r.status).toBe(200);
    }

    const seventh = await invokeApp(
      h.app,
      'POST',
      '/api/v1/public/shops/campus-xerox/uploads/init',
      {
        body: makeSingleFileInitBody('idem_wifi_flooder_0007', { customerName: 'Flooder' }),
      },
    );
    expect(seventh.status).toBe(429);

    const outage = createOrderTestHarness({ s3Outage: true });
    await outage.createShop('Outage Shop', 'outage-shop');
    const outageRes = await invokeApp(
      outage.app,
      'POST',
      '/api/v1/public/shops/outage-shop/uploads/init',
      {
        body: makeSingleFileInitBody('idem_s3_outage_000001'),
      },
    );
    expect(outageRes.status).toBe(503);
    expect(outageRes.json()).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });

    const disabled = createOrderTestHarness({ uploadsEnabled: false });
    await disabled.createShop('Flag Off Shop', 'flag-off');
    const blockedRes = await invokeApp(
      disabled.app,
      'POST',
      '/api/v1/public/shops/flag-off/uploads/init',
      {
        body: makeSingleFileInitBody('idem_disabled_test_1'),
      },
    );
    expect(blockedRes.status).toBe(503);

    const agg = createOrderTestHarness();
    await agg.createShop('Agg Shop', 'agg-shop');
    const initAgg = await invokeApp(agg.app, 'POST', '/api/v1/public/shops/agg-shop/uploads/init', {
      body: {
        customerName: 'Ravi',
        idempotencyKey: 'idem_agg_limit_0001',
        files: Array.from({ length: 4 }, (_, idx) => ({
          clientFileId: `m${idx}`,
          originalFilename: `doc${idx}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        })),
      },
    });
    const aggSess = initAgg.json<InitUploadSessionResponse>();
    for (const grant of aggSess.grants) {
      agg.putMockUploadFromUrl(
        grant.uploadUrl,
        MAGIC_HEADERS.pdf,
        40 * 1024 * 1024,
        grant.clientFileId,
      );
    }
    const aggRes = await invokeApp(agg.app, 'POST', '/api/v1/public/shops/agg-shop/orders', {
      body: { uploadSessionId: aggSess.uploadSessionId, idempotencyKey: 'idem_agg_commit_01' },
    });
    expect(aggRes.status).toBe(400);
  });
});
