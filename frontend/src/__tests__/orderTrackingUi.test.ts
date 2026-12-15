import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ORDER_ROUTES, type PublicOrderTrackingDto } from '@printdesk/contracts';
import { CustomerUploadForm } from '../components/storefront/CustomerUploadForm';
import { OrderConfirmationView } from '../components/storefront/OrderConfirmationView';
import { OrderTrackingView } from '../components/storefront/OrderTrackingView';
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

    const formHtml = renderToStaticMarkup(
      createElement(CustomerUploadForm, {
        shop: { name: 'Lakshmi Prints', slug: 'lakshmi-prints', isActive: true },
      }),
    );
    expect(formHtml).toContain('Send to Print Shop');
    expect(formHtml).toContain('data-sticky-footer="true"');
    expect(formHtml.match(/type="submit"/g)).toHaveLength(1);
    expect(formHtml.match(/<h1\b/g)).toHaveLength(1);

    const confirmHtml = renderToStaticMarkup(
      createElement(OrderConfirmationView, {
        shopName: 'Lakshmi Prints',
        order: {
          orderNumber: 'PD-1009',
          status: 'RECEIVED',
          trackingToken: 't'.repeat(32),
          trackingPath: `/track/${'t'.repeat(32)}`,
          expiresAt: '2026-12-13T10:00:00.000Z',
          filesCount: 1,
        },
        onSendMore: () => undefined,
      }),
    );
    expect(confirmHtml).toContain('Files received by Lakshmi Prints');
    expect(confirmHtml).toContain('PD-1009');
    expect(confirmHtml).toContain('Remaining time');
    expect(confirmHtml).toContain('Track My Request');
    expect(confirmHtml.match(/Track My Request/g)).toHaveLength(1);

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
    expect(validatedHtml).toContain('Delete uploaded files now');

    const expiredTrackHtml = renderToStaticMarkup(
      createElement(OrderTrackingView, {
        order: sampleOrder,
        nowMs: Date.parse(sampleOrder.expiresAt) + 1000,
        refreshing: false,
        onRefresh: () => undefined,
        onDeleteFilesNow: () => undefined,
      }),
    );
    expect(expiredTrackHtml).not.toContain('Delete uploaded files now');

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
