import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ORDER_ROUTES, type PublicOrderTrackingDto } from '@printdesk/contracts';
import { CustomerUploadForm } from '../components/storefront/CustomerUploadForm';
import { OrderTrackingView } from '../components/storefront/OrderTrackingView';
import { UploadSuccessView } from '../components/storefront/UploadSuccessView';
import { AppShell } from '../components/ui/AppShell';
import { ErrorStatePanel } from '../components/ui/ErrorStatePanel';
import { getTrackedOrder } from '../lib/api/orders';
import { formatRemainingCountdown } from '../lib/orderFormatting';
import { mapSubmissionResultToFeedback } from '../lib/uploadUiState';

describe('Phase 06E private tracking fetch hygiene, sticky CTA footer, and UI accessibility', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('bypasses tracking cache, renders single sticky CTA, and distinguishes submission from scan', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    const sampleOrder: PublicOrderTrackingDto = {
      shopName: 'Lakshmi Prints',
      shopSlug: 'lakshmi-prints',
      orderNumber: 'PD-1009',
      status: 'RECEIVED',
      downloadAuthorized: false,
      downloadConsentUpdatedAt: null,
      filesCount: 1,
      files: [
        {
          id: 'f1',
          originalFilename: 'passport.png',
          extension: 'png',
          mimeType: 'image/png',
          sizeBytes: 2048,
          scanStatus: 'PENDING_SCAN',
          failureReason: null,
        },
      ],
      submittedAt: '2026-12-12T10:00:00.000Z',
      expiresAt: '2026-12-13T10:00:00.000Z',
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain(ORDER_ROUTES.trackOrder.replace(':trackingToken', 'tok_private_12345'));
      return new Response(JSON.stringify(sampleOrder), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([getTrackedOrder('tok_private_12345'), getTrackedOrder('tok_private_12345')]);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const nowMs = Date.parse('2026-12-12T20:30:00.000Z');
    expect(formatRemainingCountdown('2026-12-13T10:00:00.000Z', nowMs)).toBe('13h 30m remaining');
    expect(formatRemainingCountdown('2026-12-12T10:00:00.000Z', nowMs)).toBe('Expired');

    const shellHtml = renderToStaticMarkup(
      createElement(AppShell, { storefrontShopName: 'Lakshmi Prints', footerVariant: 'customer' }),
    );
    expect(shellHtml).toContain('/branding/mark.svg');
    expect(shellHtml).toContain('Lakshmi Prints');
    expect(shellHtml).not.toContain('/branding/header.svg');

    const formHtml = renderToStaticMarkup(
      createElement(CustomerUploadForm, {
        shop: { name: 'Lakshmi Prints', slug: 'lakshmi-prints', isActive: true },
      }),
    );
    expect(formHtml).toContain('Upload PDFs or photos');
    expect(formHtml).toContain('Submit');
    expect(formHtml).toContain('<dialog');
    expect(formHtml.match(/type="submit"/g)).toHaveLength(1);
    expect(formHtml.match(/<h1\b/g)).toHaveLength(2);

    const singleSuccessHtml = renderToStaticMarkup(
      createElement(UploadSuccessView, {
        shopName: 'Lakshmi Prints',
        filesCount: 1,
        totalBytes: 3_355_443,
        headingId: 'success-heading',
        onDone: () => undefined,
      }),
    );
    expect(formHtml).toContain('/branding/mark.svg');
    expect(formHtml).toContain('Lakshmi Prints');
    expect(singleSuccessHtml).toContain('Files sent successfully!');
    expect(singleSuccessHtml).toContain('Your files have been securely sent to Lakshmi Prints.');
    expect(singleSuccessHtml).toContain('1 file · 3.2 MB');
    expect(singleSuccessHtml).toContain('Done');
    expect(singleSuccessHtml).not.toContain('Track My Request');
    expect(singleSuccessHtml).not.toContain('Request ID');
    expect(singleSuccessHtml).not.toContain('Copy private link');
    expect(singleSuccessHtml).not.toContain('Remaining time');
    expect(singleSuccessHtml).not.toContain('Send more files');

    const pluralSuccessHtml = renderToStaticMarkup(
      createElement(UploadSuccessView, {
        shopName: 'Lakshmi Prints',
        filesCount: 3,
        totalBytes: 5_242_880,
        headingId: 'success-heading-2',
        onDone: () => undefined,
      }),
    );
    expect(pluralSuccessHtml).toContain('3 files · 5.0 MB');

    const trackingHtml = renderToStaticMarkup(
      createElement(OrderTrackingView, {
        order: sampleOrder,
        nowMs,
        refreshing: false,
        onRefresh: () => undefined,
      }),
    );
    expect(trackingHtml).toContain('aria-current="step"');
    expect(trackingHtml).toContain('Security check in progress');
    expect(trackingHtml).toContain('passport.png');

    const validatedHtml = renderToStaticMarkup(
      createElement(OrderTrackingView, {
        order: {
          ...sampleOrder,
          files: [{ ...sampleOrder.files[0]!, scanStatus: 'VALIDATED' }],
        },
        nowMs,
        refreshing: false,
        onRefresh: () => undefined,
        onDeleteFilesNow: () => undefined,
      }),
    );
    expect(validatedHtml).toContain('Validated · ready');
    expect(validatedHtml).not.toContain('Security check in progress');
    expect(validatedHtml).toContain('Delete my files');

    const expiredTrackHtml = renderToStaticMarkup(
      createElement(OrderTrackingView, {
        order: sampleOrder,
        nowMs: Date.parse(sampleOrder.expiresAt) + 1000,
        refreshing: false,
        onRefresh: () => undefined,
        onDeleteFilesNow: () => undefined,
      }),
    );
    expect(expiredTrackHtml).not.toContain('Delete my files');

    const errHtml = renderToStaticMarkup(
      createElement(ErrorStatePanel, {
        title: 'Shop storefront unavailable',
        message: 'Unable to load shop.',
        onRetry: () => undefined,
      }),
    );
    expect(errHtml).toContain('Try again');

    const mappedValidation = mapSubmissionResultToFeedback(
      {
        outcome: 'validation_error',
        fieldErrors: {
          customerName: 'Please enter your name.',
          files: 'Select at least one PDF or photo to print.',
        },
        message: 'Select at least one PDF or photo to print.',
        firstErrorField: 'customerName',
      },
      false,
    );
    expect(mappedValidation.bannerMessage).toBeNull();
    expect(mappedValidation.fieldErrors['files']).toBe(
      'Select at least one PDF or photo to print.',
    );
  });
});
