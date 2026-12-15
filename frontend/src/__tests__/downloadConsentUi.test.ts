import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type {
  DownloadAuthorizationActor,
  OperatorOrderDetailDto,
  PublicOrderTrackingDto,
} from '@printdesk/contracts';
import { OrderDetailPanel } from '../components/shop/OrderDetailPanel';
import { ProtectedDocumentPreviewDialog } from '../components/shop/ProtectedDocumentPreviewDialog';
import { DownloadConsentControl } from '../components/storefront/DownloadConsentControl';
import { OrderTrackingView } from '../components/storefront/OrderTrackingView';
import { applySseEventToDetail } from '../lib/operatorOrderState';

const BASE_ORDER: OperatorOrderDetailDto = {
  id: 'ord_dl_1',
  shopId: 'shop_1',
  orderNumber: 'PD-3001',
  customerName: 'Lakshmi',
  status: 'RECEIVED',
  downloadAuthorized: true,
  downloadConsentUpdatedAt: '2026-12-12T10:00:00.000Z',
  filesCount: 2,
  storageCleanupStatus: 'NONE',
  uploadCompletedAt: '2026-12-12T10:00:00.000Z',
  expiresAt: '2026-12-13T10:00:00.000Z',
  createdAt: '2026-12-12T10:00:00.000Z',
  printInstructions: 'Color print',
  files: [
    {
      id: 'f_ready',
      assetId: 'as_1',
      originalFilename: '../../passport\r\n.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1200,
      stage: 'originals',
      scanStatus: 'VALIDATED',
      failureReason: null,
    },
    {
      id: 'f_pending',
      assetId: 'as_2',
      originalFilename: 'photo.jpg',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 900,
      stage: null,
      scanStatus: 'PENDING_SCAN',
      failureReason: null,
    },
  ],
};

const NOW_ACTIVE = Date.parse('2026-12-12T12:00:00.000Z');
const NOW_EXPIRED = Date.parse('2026-12-13T12:00:00.000Z');
const OWNER_ACTOR: DownloadAuthorizationActor = {
  isActiveUser: true,
  hasActiveMembership: true,
  role: 'OWNER',
};
const OPERATOR_ACTOR: DownloadAuthorizationActor = {
  isActiveUser: true,
  hasActiveMembership: true,
  role: 'OPERATOR',
};

function renderPanel(
  order: OperatorOrderDetailDto,
  actor: DownloadAuthorizationActor | undefined,
  nowMs = NOW_ACTIVE,
): string {
  return renderToStaticMarkup(
    createElement(OrderDetailPanel, {
      order,
      selectedFileIds: ['f_ready'],
      loading: false,
      mutatingStatus: false,
      error: null,
      nowMs,
      downloadActor: actor,
      getFileStreamUrl: (fid) => `/api/v1/shops/shop_1/orders/ord_dl_1/files/${fid}/stream`,
      getFileDownloadUrl: (fid) => `/api/v1/shops/shop_1/orders/ord_dl_1/files/${fid}/download`,
      onBackToQueue: () => undefined,
      onRetryDetail: () => undefined,
      onToggleFile: () => undefined,
      onToggleAllFiles: () => undefined,
      onStatusTransition: () => undefined,
    }),
  );
}

describe('Customer download consent & operator Download visibility UI', () => {
  it('renders unchecked upload consent with exact disclosures and accessible tracking toggle', () => {
    const uploadCheckboxHtml = renderToStaticMarkup(
      createElement(DownloadConsentControl, {
        mode: 'checkbox',
        authorized: false,
        onChange: () => undefined,
      }),
    );
    expect(uploadCheckboxHtml).toContain('type="checkbox"');
    expect(uploadCheckboxHtml).not.toContain('checked=""');
    expect(uploadCheckboxHtml).toContain(
      'Allow the shop owner and authorized staff to download my files.',
    );
    expect(uploadCheckboxHtml).toContain(
      'Enable this option for online application filling, registrations or other services requiring downloaded documents.',
    );
    expect(uploadCheckboxHtml).toContain(
      'Downloaded copies may remain on the shop&#x27;s device even after your files expire in PrintDesk.',
    );
    expect(uploadCheckboxHtml).toContain(
      'aria-describedby="download-consent-help download-consent-retention"',
    );

    const trackingOrder: PublicOrderTrackingDto = {
      shopName: 'Lakshmi Prints',
      shopSlug: 'lakshmi',
      orderNumber: 'PD-3001',
      status: 'RECEIVED',
      downloadAuthorized: true,
      downloadConsentUpdatedAt: '2026-12-12T10:05:00.000Z',
      filesCount: 1,
      files: [
        {
          id: 'f1',
          originalFilename: 'doc.pdf',
          extension: 'pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1200,
          scanStatus: 'VALIDATED',
          failureReason: null,
        },
      ],
      submittedAt: '2026-12-12T10:00:00.000Z',
      expiresAt: '2026-12-13T10:00:00.000Z',
    };
    const trackingActiveHtml = renderToStaticMarkup(
      createElement(OrderTrackingView, {
        order: trackingOrder,
        nowMs: NOW_ACTIVE,
        refreshing: false,
        onRefresh: () => undefined,
        onToggleDownloadConsent: () => undefined,
      }),
    );
    expect(trackingActiveHtml).toContain('Revoke download permission');

    const trackingExpiredHtml = renderToStaticMarkup(
      createElement(OrderTrackingView, {
        order: { ...trackingOrder, downloadAuthorized: false },
        nowMs: NOW_EXPIRED,
        refreshing: false,
        onRefresh: () => undefined,
        onToggleDownloadConsent: () => undefined,
      }),
    );
    expect(trackingExpiredHtml).not.toContain('Allow file downloads');
  });

  it('strictly shows Download only when authorized, completely hiding otherwise and preserving Open preview', () => {
    const ownerHtml = renderPanel(BASE_ORDER, OWNER_ACTOR);
    expect(ownerHtml).toContain('>Download<');
    expect(ownerHtml).toContain('/files/f_ready/download');
    expect(ownerHtml).toContain('download="passport__.pdf"');
    expect(ownerHtml).not.toContain('/files/f_pending/download');
    expect(ownerHtml).toContain('>Open<');

    const operatorHtml = renderPanel(BASE_ORDER, OPERATOR_ACTOR);
    expect(operatorHtml).toContain('>Download<');

    // No consent / revoked / expired / inactive member: completely hidden, no disabled Download or locks
    for (const html of [
      renderPanel({ ...BASE_ORDER, downloadAuthorized: false }, OWNER_ACTOR),
      renderPanel(BASE_ORDER, OWNER_ACTOR, NOW_EXPIRED),
      renderPanel(BASE_ORDER, { isActiveUser: true, hasActiveMembership: false, role: 'OPERATOR' }),
      renderPanel(BASE_ORDER, undefined),
    ]) {
      expect(html).not.toContain('>Download<');
      expect(html).not.toContain('/download');
    }

    // Preview Open remains present when consent is false without exposing raw stream href links
    const unconsentedHtml = renderPanel({ ...BASE_ORDER, downloadAuthorized: false }, OWNER_ACTOR);
    expect(unconsentedHtml).toContain('>Open<');
    expect(unconsentedHtml).not.toContain(
      'href="/api/v1/shops/shop_1/orders/ord_dl_1/files/f_ready/stream"',
    );

    const expiredPreviewHtml = renderToStaticMarkup(
      createElement(ProtectedDocumentPreviewDialog, {
        shopId: 'shop_1',
        orderId: 'ord_dl_1',
        file: BASE_ORDER.files[0]!,
        expired: true,
        onClose: () => undefined,
      }),
    );
    expect(expiredPreviewHtml).toContain('Order expired');
    expect(expiredPreviewHtml).not.toContain('>Print<');
    expect(expiredPreviewHtml).not.toContain('Original quality');
    expect(expiredPreviewHtml).not.toContain('Open PDF in tab');

    const activePreviewHtml = renderToStaticMarkup(
      createElement(ProtectedDocumentPreviewDialog, {
        shopId: 'shop_1',
        orderId: 'ord_dl_1',
        file: BASE_ORDER.files[0]!,
        expired: false,
        onClose: () => undefined,
      }),
    );
    expect(activePreviewHtml).toContain('>Print<');
    expect(activePreviewHtml).toContain('>Close<');
    expect(activePreviewHtml).toContain('Browsers cannot block screenshots');

    const heicPreviewHtml = renderToStaticMarkup(
      createElement(ProtectedDocumentPreviewDialog, {
        shopId: 'shop_1',
        orderId: 'ord_dl_1',
        file: { ...BASE_ORDER.files[0]!, extension: 'heic', mimeType: 'image/heic' },
        expired: false,
        onClose: () => undefined,
      }),
    );
    expect(heicPreviewHtml).not.toContain('>Print<');

    // Live SSE revocation updates detail and hides Download immediately
    const revokedDetail = applySseEventToDetail(BASE_ORDER, {
      type: 'order.updated',
      shopId: 'shop_1',
      order: { ...BASE_ORDER, downloadAuthorized: false },
    })!;
    expect(renderPanel(revokedDetail, OWNER_ACTOR)).not.toContain('>Download<');
  });
});
