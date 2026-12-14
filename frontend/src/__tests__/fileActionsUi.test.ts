import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DownloadAuthorizationActor, OperatorOrderDetailDto } from '@printdesk/contracts';
import { OrderDetailPanel } from '../components/shop/OrderDetailPanel';
import { ProtectedDocumentPreviewDialog } from '../components/shop/ProtectedDocumentPreviewDialog';
import {
  captureWorkspaceScroll,
  resolveEditorInitialFiles,
  resolveLivePreviewFile,
  restoreWorkspaceScroll,
} from '../lib/operatorDetailState';

const NOW_ACTIVE = Date.parse('2026-12-12T12:00:00.000Z');
const OPERATOR_ACTOR: DownloadAuthorizationActor = {
  isActiveUser: true,
  hasActiveMembership: true,
  role: 'OPERATOR',
};
const noop = () => undefined;

const MIXED_ORDER: OperatorOrderDetailDto = {
  id: 'ord_fa_1',
  shopId: 'shop_1',
  orderNumber: 'PD-4001',
  customerName: 'Lakshmi',
  status: 'RECEIVED',
  downloadAuthorized: true,
  downloadConsentUpdatedAt: '2026-12-12T10:00:00.000Z',
  filesCount: 3,
  storageCleanupStatus: 'NONE',
  uploadCompletedAt: '2026-12-12T10:00:00.000Z',
  expiresAt: '2026-12-13T10:00:00.000Z',
  createdAt: '2026-12-12T10:00:00.000Z',
  printInstructions: 'Color print',
  files: [
    {
      id: 'f_jpg',
      assetId: 'as_jpg',
      originalFilename: 'portrait.jpg',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1500,
      stage: 'originals',
      scanStatus: 'CLEAN',
      failureReason: null,
    },
    {
      id: 'f_pdf',
      assetId: 'as_pdf',
      originalFilename: 'document.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2200,
      stage: 'originals',
      scanStatus: 'VALIDATED',
      failureReason: null,
    },
    {
      id: 'f_heic',
      assetId: 'as_heic',
      originalFilename: 'camera.heic',
      extension: 'heic',
      mimeType: 'image/heic',
      sizeBytes: 3100,
      stage: 'originals',
      scanStatus: 'CLEAN',
      failureReason: null,
    },
  ],
};

describe('Centralized OrderFileActions, live viewer reconciliation, and scroll restoration', () => {
  it('enforces shared row and modal file-action rules across formats, consent, cleanup, and role', () => {
    const rowHtml = renderToStaticMarkup(
      createElement(OrderDetailPanel, {
        order: MIXED_ORDER,
        selectedFileIds: ['f_jpg', 'f_pdf'],
        loading: false,
        mutatingStatus: false,
        error: null,
        nowMs: NOW_ACTIVE,
        downloadActor: OPERATOR_ACTOR,
        getFileStreamUrl: (fid) => `/api/v1/shops/shop_1/orders/ord_fa_1/files/${fid}/stream`,
        getFileDownloadUrl: (fid) => `/api/v1/shops/shop_1/orders/ord_fa_1/files/${fid}/download`,
        onBackToQueue: noop,
        onRetryDetail: noop,
        onToggleFile: noop,
        onToggleAllFiles: noop,
        onEditFile: noop,
        onPrintFile: noop,
        onOpenFile: noop,
        onStatusTransition: noop,
      }),
    );
    expect(rowHtml).toContain('aria-label="Edit portrait.jpg"');
    expect(rowHtml).not.toContain('aria-label="Edit document.pdf"');
    expect(rowHtml).not.toContain('aria-label="Edit camera.heic"');
    expect(rowHtml).toContain('aria-label="Print portrait.jpg"');
    expect(rowHtml).toContain('aria-label="Print document.pdf"');
    expect(rowHtml).not.toContain('aria-label="Print camera.heic"');
    expect(rowHtml).toContain('aria-label="Open portrait.jpg"');
    expect(rowHtml).toContain('aria-label="Open document.pdf"');
    expect(rowHtml).not.toContain('aria-label="Open camera.heic"');
    expect(rowHtml).toContain('aria-label="Download camera.heic"');

    const renderModal = (
      order: OperatorOrderDetailDto,
      file: OperatorOrderDetailDto['files'][number],
      actor: DownloadAuthorizationActor = OPERATOR_ACTOR,
    ) =>
      renderToStaticMarkup(
        createElement(ProtectedDocumentPreviewDialog, {
          shopId: 'shop_1',
          orderId: 'ord_fa_1',
          order,
          file,
          expired: false,
          nowMs: NOW_ACTIVE,
          downloadActor: actor,
          getFileDownloadUrl: (fid) => `/api/v1/shops/shop_1/orders/ord_fa_1/files/${fid}/download`,
          onEditFile: noop,
          onClose: noop,
        }),
      );

    const imgModalHtml = renderModal(MIXED_ORDER, MIXED_ORDER.files[0]!);
    expect(imgModalHtml).toContain('>Edit<');
    expect(imgModalHtml).toContain('>Download<');
    expect(imgModalHtml).toContain('>Print<');
    expect(imgModalHtml).not.toContain('>Open<');

    const pdfModalHtml = renderModal(MIXED_ORDER, MIXED_ORDER.files[1]!);
    expect(pdfModalHtml).not.toContain('>Edit<');
    expect(pdfModalHtml).toContain('>Download<');
    expect(pdfModalHtml).toContain('>Print<');

    const revokedModalHtml = renderModal(
      { ...MIXED_ORDER, downloadAuthorized: false },
      MIXED_ORDER.files[0]!,
    );
    expect(revokedModalHtml).not.toContain('>Download<');
    expect(revokedModalHtml).toContain('>Edit<');
    expect(revokedModalHtml).toContain('>Print<');

    for (const bad of [
      {
        order: { ...MIXED_ORDER, storageCleanupStatus: 'VERIFIED' as const },
        actor: OPERATOR_ACTOR,
      },
      {
        order: MIXED_ORDER,
        actor: { isActiveUser: true, hasActiveMembership: false, role: 'OPERATOR' as const },
      },
    ]) {
      const deadHtml = renderModal(bad.order, MIXED_ORDER.files[0]!, bad.actor);
      expect(deadHtml).not.toContain('>Edit<');
      expect(deadHtml).not.toContain('>Download<');
      expect(deadHtml).not.toContain('>Print<');
    }
  });

  it('resolves live SSE preview files, single-file editor targets without mutating bulk selection, and scroll state', () => {
    const updatedOrder: OperatorOrderDetailDto = {
      ...MIXED_ORDER,
      files: [
        { ...MIXED_ORDER.files[0]!, scanStatus: 'FAILED', stage: null },
        MIXED_ORDER.files[1]!,
        MIXED_ORDER.files[2]!,
      ],
    };
    expect(
      resolveLivePreviewFile(updatedOrder, { orderId: 'ord_fa_1', fileId: 'f_jpg' })?.scanStatus,
    ).toBe('FAILED');
    expect(
      resolveLivePreviewFile(updatedOrder, { orderId: 'ord_fa_1', fileId: 'gone' }),
    ).toBeNull();

    const selectedIds = ['f_jpg', 'f_pdf'];
    expect(
      resolveEditorInitialFiles(
        MIXED_ORDER,
        selectedIds,
        [MIXED_ORDER.files[0]!],
        OPERATOR_ACTOR,
        NOW_ACTIVE,
      ).map((f) => f.id),
    ).toEqual(['f_jpg']);
    expect(selectedIds).toEqual(['f_jpg', 'f_pdf']);
    expect(
      resolveEditorInitialFiles(
        MIXED_ORDER,
        selectedIds,
        [MIXED_ORDER.files[1]!],
        OPERATOR_ACTOR,
        NOW_ACTIVE,
      ),
    ).toEqual([]);

    const scrollToSpy = vi.fn();
    vi.stubGlobal('window', { scrollY: 320, scrollTo: scrollToSpy });
    const fakePanel = { scrollTop: 145 } as HTMLElement;
    const snap = captureWorkspaceScroll(fakePanel);
    fakePanel.scrollTop = 0;
    restoreWorkspaceScroll(fakePanel, snap);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 320, behavior: 'instant' });
    expect(fakePanel.scrollTop).toBe(145);
    vi.unstubAllGlobals();
  });
});
