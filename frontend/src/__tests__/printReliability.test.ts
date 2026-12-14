import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BACKGROUND_SPEC,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type OperatorOrderDetailDto,
} from '@printdesk/contracts';
import { OrderDetailMetaSummary } from '../components/shop/OrderDetailMetaSummary';
import { OrderDetailPanel } from '../components/shop/OrderDetailPanel';
import { executeLayoutSaveOrPrint, DEFAULT_SHEET_CANVAS } from '../lib/editor/editorDocHelpers';
import * as sheetPrintExport from '../lib/editor/sheetPrintExport';
import type { EditorImageResourcePool } from '../lib/editor/imageResourcePool';
import type { AdjustmentWorkerPool } from '../lib/editor/adjustmentWorkerClient';
import * as nativePrintRunner from '../lib/print/nativePrintRunner';
import {
  isEditableOrderImage,
  printLoadedEntriesInOrder,
  type LoadedPrintFileEntry,
} from '../lib/print/printWorkspaceState';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const makeFile = (
  id: string,
  mimeType: OperatorOrderDetailDto['files'][number]['mimeType'],
  extension: OperatorOrderDetailDto['files'][number]['extension'],
): OperatorOrderDetailDto['files'][number] => ({
  id,
  assetId: `as_${id}`,
  originalFilename: `${id}.${extension}`,
  extension,
  mimeType,
  sizeBytes: 1000,
  stage: 'originals',
  scanStatus: 'CLEAN',
  failureReason: null,
});

describe('PR 2 print reliability, unsupported format gating, and decoupled Save & Print', () => {
  it('excludes PDF and browser-undecodable images from Edit Selected eligibility', () => {
    expect(isEditableOrderImage(makeFile('img', 'image/png', 'png'))).toBe(true);
    expect(isEditableOrderImage(makeFile('jpg', 'image/jpeg', 'jpg'))).toBe(true);
    expect(isEditableOrderImage(makeFile('heic', 'image/heic', 'heic'))).toBe(false);
    expect(isEditableOrderImage(makeFile('tiff', 'image/tiff', 'tiff'))).toBe(false);
    expect(isEditableOrderImage(makeFile('pdf', 'application/pdf', 'pdf'))).toBe(false);
  });

  it('prints mixed images and PDFs in file order via centralized native runners', async () => {
    const callOrder: string[] = [];
    vi.spyOn(nativePrintRunner, 'printImageBatchViaIframe').mockImplementation(async (imgs) => {
      callOrder.push(`imgs:${imgs.map((i) => i.id).join(',')}`);
      return 'invoked';
    });
    vi.spyOn(nativePrintRunner, 'printPdfViaIframe').mockImplementation(async (url) => {
      callOrder.push(`pdf:${url}`);
      return 'opened_tab';
    });

    const entries: LoadedPrintFileEntry[] = [
      {
        file: makeFile('i1', 'image/png', 'png'),
        status: 'ready',
        objectUrl: 'blob:i1',
        error: null,
      },
      {
        file: makeFile('i2', 'image/jpeg', 'jpg'),
        status: 'ready',
        objectUrl: 'blob:i2',
        error: null,
      },
      {
        file: makeFile('p1', 'application/pdf', 'pdf'),
        status: 'ready',
        objectUrl: 'blob:p1',
        error: null,
      },
      {
        file: makeFile('i3', 'image/png', 'png'),
        status: 'ready',
        objectUrl: 'blob:i3',
        error: null,
      },
    ];
    const outcome = await printLoadedEntriesInOrder(entries);
    expect(outcome).toBe('invoked');
    expect(callOrder).toEqual(['imgs:i1,i2', 'pdf:blob:p1', 'imgs:i3']);
  });

  it('allows Save & Print to finish printing cleanly even if backend layout save fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network offline')));
    vi.spyOn(sheetPrintExport, 'printComposedSheetViaNativeDialog').mockResolvedValue('invoked');
    const item = {
      id: 'pl-1',
      fileId: 'img',
      assetId: 'as_img',
      pageIndex: 0,
      xMm: 10,
      yMm: 10,
      widthMm: 35,
      heightMm: 45,
      zIndex: 0,
      transform: structuredClone(DEFAULT_IMAGE_TRANSFORM),
      adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
      background: { ...DEFAULT_BACKGROUND_SPEC },
    };

    const res = await executeLayoutSaveOrPrint({
      kind: 'printing',
      asNew: false,
      shopId: 'shop_1',
      orderId: 'ord_1',
      orderNumber: 'PD-101',
      layoutId: null,
      layoutName: 'Sheet',
      doc: { canvasSpec: { ...DEFAULT_SHEET_CANVAS }, items: [item] },
      pool: { get: () => undefined } as unknown as EditorImageResourcePool,
      workerPool: {} as AdjustmentWorkerPool,
    });
    expect(res.saved).toBeNull();
    expect(res.errorNotice).toBe(true);
    expect(res.notice).toContain('Print dialog opened, but layout could not be saved');
  });

  it('renders instructions only when non-empty and keeps direct print/status controls in OrderDetailPanel', () => {
    const noop = () => undefined;
    const nowMs = Date.parse('2026-12-12T12:00:00.000Z');
    const order: OperatorOrderDetailDto = {
      id: 'ord_r1',
      shopId: 'shop_1',
      orderNumber: 'PD-401',
      customerName: 'Asha',
      status: 'RECEIVED',
      downloadAuthorized: false,
      downloadConsentUpdatedAt: null,
      filesCount: 1,
      storageCleanupStatus: 'NONE',
      uploadCompletedAt: '2026-12-12T10:00:00.000Z',
      expiresAt: '2026-12-13T10:00:00.000Z',
      createdAt: '2026-12-12T10:00:00.000Z',
      printInstructions: '3 copies, 4x6 landscape',
      files: [makeFile('img', 'image/png', 'png')],
    };
    const withInstr = renderToStaticMarkup(
      createElement(OrderDetailMetaSummary, { order, expired: false, nowMs, onBackToQueue: noop }),
    );
    expect(withInstr).toContain('3 copies, 4x6 landscape');

    const withoutInstr = renderToStaticMarkup(
      createElement(OrderDetailMetaSummary, {
        order: { ...order, printInstructions: '   ' },
        expired: false,
        nowMs,
        onBackToQueue: noop,
      }),
    );
    expect(withoutInstr).not.toContain('Print instructions');
    expect(withoutInstr).not.toContain('No special');

    const panelHtml = renderToStaticMarkup(
      createElement(OrderDetailPanel, {
        order,
        selectedFileIds: ['img'],
        loading: false,
        mutatingStatus: false,
        printing: true,
        printError: null,
        error: null,
        nowMs,
        getFileStreamUrl: (fid) => `/stream/${fid}`,
        onBackToQueue: noop,
        onRetryDetail: noop,
        onToggleFile: noop,
        onToggleAllFiles: noop,
        onStatusTransition: noop,
        onOpenPrint: noop,
      }),
    );
    expect(panelHtml).toContain('Preparing print…');
    expect(panelHtml).toContain('Start Preparing');
    expect(panelHtml).toContain('Mark Ready for Pickup');
    expect(panelHtml).not.toContain('Retry Print');
    expect(panelHtml).not.toContain('Print Preview');
  });
});
