import express from 'express';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  LAYOUT_ROUTES,
  SHOP_ROUTES,
  SavedLayoutDetailDtoSchema,
  type OperatorOrderDetailDto,
  type SavedLayoutDetailDto,
  type SavedLayoutListResponse,
  type SavedLayoutSummaryDto,
} from '@printdesk/contracts';
import { signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createDashboardHarness } from './operatorOrderHarness.js';
import { sendValidatedJson } from '../controllers/http.js';
import { createErrorHandler } from '../middleware/errorHandler.js';

function fillRoute(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce((acc, [k, v]) => acc.replace(`:${k}`, v), template);
}

describe('Phase 09.1 SavedLayout API isolation, gating, and expiry lock', () => {
  it('validates shop isolation, CSRF, clean image eligibility, and expiry', async () => {
    const harness = createDashboardHarness();
    const userA = await signInTestUser(harness.app, harness.sentOtps, 'layout-a@printdesk.test');
    const userB = await signInTestUser(harness.app, harness.sentOtps, 'layout-b@printdesk.test');

    const createShop = async (auth: typeof userA, slug: string) =>
      (
        await invokeApp(harness.app, 'POST', SHOP_ROUTES.create, {
          headers: { cookie: auth.cookie, 'x-csrf-token': auth.csrfToken },
          body: { name: `Shop ${slug}`, slug },
        })
      ).json<{ id: string }>().id;

    const shopOneId = await createShop(userA, 'layout-shop-1');
    await createShop(userB, 'layout-shop-2');

    const seeded = await harness.seedOrder({
      shopId: shopOneId,
      orderNumber: 'PD-1001',
      customerName: 'Sita',
      completedAtMs: Date.UTC(2026, 11, 12, 9, 0, 0),
      files: [
        { assetId: 'as_clean_1', filename: 'img.jpg', ext: 'jpg', mime: 'image/jpeg', size: 120 },
        { assetId: 'as_pend_2', filename: 'wait.jpg', ext: 'jpg', mime: 'image/jpeg', size: 120 },
        {
          assetId: 'as_pdf_3',
          filename: 'doc.pdf',
          ext: 'pdf',
          mime: 'application/pdf',
          size: 220,
        },
      ],
    });
    const orderEntry = harness.orderStore.orders.find((o) => o.order.id === seeded.order.id)!;
    const [imgClean, imgPending, pdfClean] = [
      orderEntry.files[0]!,
      orderEntry.files[1]!,
      orderEntry.files[2]!,
    ];
    imgClean.scanStatus = 'VALIDATED';
    imgClean.stage = 'originals';
    imgClean.storageKey = 'printdesk/development/img_clean';
    pdfClean.scanStatus = 'CLEAN';
    pdfClean.stage = 'originals';
    pdfClean.storageKey = 'printdesk/development/pdf_clean';

    const makeBody = (file: typeof imgClean, layoutName: string) => ({
      name: layoutName,
      canvas: { widthMm: 210, heightMm: 297, pageCount: 1 },
      items: [
        {
          id: 'pl_1',
          fileId: file.id,
          assetId: file.assetId,
          pageIndex: 0,
          xMm: 12,
          yMm: 14,
          widthMm: 35,
          heightMm: 45,
          zIndex: 0,
          transform: DEFAULT_IMAGE_TRANSFORM,
          adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
        },
      ],
    });

    const collectionUrl = fillRoute(LAYOUT_ROUTES.listLayouts, {
      shopId: shopOneId,
      orderId: seeded.order.id,
    });
    const postLayout = (file: typeof imgClean, title: string, withCsrf = true) =>
      invokeApp(harness.app, 'POST', collectionUrl, {
        headers: withCsrf
          ? { cookie: userA.cookie, 'x-csrf-token': userA.csrfToken }
          : { cookie: userA.cookie },
        body: makeBody(file, title),
      });

    expect((await invokeApp(harness.app, 'POST', collectionUrl, { body: {} })).status).toBe(401);
    expect((await postLayout(imgClean, 'No CSRF', false)).status).toBe(403);
    expect(
      (await invokeApp(harness.app, 'GET', collectionUrl, { headers: { cookie: userB.cookie } }))
        .status,
    ).toBe(403);
    expect((await postLayout(imgPending, 'Pending')).status).toBe(403);
    expect((await postLayout(pdfClean, 'PDF Rejected')).status).toBe(400);

    const createdRes = await postLayout(imgClean, 'Passport Sheet A');
    expect(createdRes.status).toBe(201);
    const created = createdRes.json<SavedLayoutDetailDto>();
    expect(created.printStatus).toBe('PENDING_PRINT');

    expect((await postLayout(imgClean, 'Passport Sheet A')).status).toBe(409);

    const statusEndpoint = fillRoute(LAYOUT_ROUTES.updateLayoutStatus, {
      shopId: shopOneId,
      orderId: seeded.order.id,
      layoutId: created.id,
    });
    const statusRes = await invokeApp(harness.app, 'PATCH', statusEndpoint, {
      headers: { cookie: userA.cookie, 'x-csrf-token': userA.csrfToken },
      body: { printStatus: 'PRINTED' },
    });
    expect(statusRes.status).toBe(200);
    expect(statusRes.json<SavedLayoutSummaryDto>().printStatus).toBe('PRINTED');

    const listed = await invokeApp(harness.app, 'GET', collectionUrl, {
      headers: { cookie: userA.cookie },
    });
    expect(listed.json<SavedLayoutListResponse>().items).toHaveLength(1);

    const refreshedOrder = (
      await invokeApp(harness.app, 'GET', `/api/v1/shops/${shopOneId}/orders/${seeded.order.id}`, {
        headers: { cookie: userA.cookie },
      })
    ).json<OperatorOrderDetailDto>();
    expect(refreshedOrder.expiresAt).toBe(seeded.order.expiresAt.toISOString());

    harness.advanceMs(25 * 3600_000);
    expect(
      (await invokeApp(harness.app, 'GET', collectionUrl, { headers: { cookie: userA.cookie } }))
        .status,
    ).toBe(403);
    expect(
      (
        await invokeApp(harness.app, 'PATCH', statusEndpoint, {
          headers: { cookie: userA.cookie, 'x-csrf-token': userA.csrfToken },
          body: { printStatus: 'PENDING_PRINT' },
        })
      ).status,
    ).toBe(403);
  });

  it('rejects out-of-contract backend responses via Schema.parse without leaking raw payloads', async () => {
    const app = express();
    app.get('/invalid-layout', (_req, res, next) => {
      try {
        sendValidatedJson(res, 200, SavedLayoutDetailDtoSchema, { id: 'bad-payload' });
      } catch (err) {
        next(err);
      }
    });
    app.use(createErrorHandler());

    const res = await invokeApp(app, 'GET', '/invalid-layout');
    expect(res.status).toBe(500);
    expect(res.json<{ code: string; message: string }>()).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred',
    });
  });
});
