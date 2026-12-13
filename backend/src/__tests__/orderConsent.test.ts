import { describe, expect, it } from 'vitest';
import { ORDER_ROUTES, type PublicOrderTrackingDto } from '@printdesk/contracts';
import { fillRouteParams } from './httpHelper.js';
import { MAGIC_HEADERS, createOrderTestHarness, invokeApp } from './orderHarness.js';

describe('Customer upload download consent defaults', () => {
  it('defaults upload consent to false, supports explicit opt-in on submit, and records customer audits', async () => {
    const h = createOrderTestHarness();
    await h.createShop('Alpha Print', 'alpha-print');

    const submit = async (downloadAuthorized?: boolean, suffix = 'a') => {
      const initRes = await invokeApp(
        h.app,
        'POST',
        fillRouteParams(ORDER_ROUTES.initUpload, { shopSlug: 'alpha-print' }),
        {
          body: {
            customerName: 'Asha',
            printInstructions: 'Color A4',
            expiryHours: 24,
            ...(downloadAuthorized === undefined ? {} : { downloadAuthorized }),
            idempotencyKey: `idem_dl_${suffix}_0123456789012`,
            files: [
              {
                clientFileId: 'c1',
                originalFilename: 'form.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 256,
              },
            ],
          },
        },
      );
      const initJson = initRes.json<{
        uploadSessionId: string;
        grants: Array<{ uploadUrl: string }>;
      }>();
      h.putMockUploadFromUrl(initJson.grants[0]!.uploadUrl, MAGIC_HEADERS.pdf, 256);
      const res = await invokeApp(
        h.app,
        'POST',
        fillRouteParams(ORDER_ROUTES.createOrder, { shopSlug: 'alpha-print' }),
        {
          body: {
            uploadSessionId: initJson.uploadSessionId,
            idempotencyKey: `commit_dl_${suffix}_0123456789`,
          },
        },
      );
      expect(res.status).toBe(201);
      return res.json<{ trackingToken: string }>().trackingToken;
    };

    const defDto = (
      await invokeApp(
        h.app,
        'GET',
        fillRouteParams(ORDER_ROUTES.trackOrder, { trackingToken: await submit(undefined, 'def') }),
      )
    ).json<PublicOrderTrackingDto>();
    expect(defDto.downloadAuthorized).toBe(false);
    expect(defDto.downloadConsentUpdatedAt).toBeNull();

    const optDto = (
      await invokeApp(
        h.app,
        'GET',
        fillRouteParams(ORDER_ROUTES.trackOrder, { trackingToken: await submit(true, 'yes') }),
      )
    ).json<PublicOrderTrackingDto>();
    expect(optDto.downloadAuthorized).toBe(true);
    expect(optDto.downloadConsentUpdatedAt).not.toBeNull();
    expect(
      h.authStore.audits.some(
        (a) => a.action === 'ORDER_DOWNLOAD_CONSENT_GRANTED' && a.actorRole === 'CUSTOMER',
      ),
    ).toBe(true);
  });
});
