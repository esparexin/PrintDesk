import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BACKGROUND_SPEC,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type OperatorOrderDetailDto,
} from '@printdesk/contracts';
import { executeLayoutSaveOrPrint, DEFAULT_SHEET_CANVAS } from '../lib/editor/editorDocHelpers';
import * as sheetPrintExport from '../lib/editor/sheetPrintExport';
import type { EditorImageResourcePool } from '../lib/editor/imageResourcePool';
import type { AdjustmentWorkerPool } from '../lib/editor/adjustmentWorkerClient';
import {
  dispatchNativePrintJob,
  getPrintPrimaryCtaLabel,
  isEditableOrderImage,
  resolvePrintOutcomeFeedback,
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

  it('reports tab-specific print labels and awaits loading PDF iframes with new-tab fallback', async () => {
    expect(getPrintPrimaryCtaLabel('ready', false, 2, 'raw.heic', 'unsupported')).toBe(
      'Preview unsupported',
    );
    expect(getPrintPrimaryCtaLabel('ready', false, 2, 'missing.pdf', 'error')).toBe(
      'File unavailable',
    );
    expect(resolvePrintOutcomeFeedback('opened_tab').phase).toBe('awaiting_confirmation');

    const pdf = makeFile('doc', 'application/pdf', 'pdf');
    const entry: LoadedPrintFileEntry = {
      file: pdf,
      status: 'ready',
      objectUrl: 'blob:pdf/1',
      error: null,
    };

    const printSpy = vi.fn();
    let onLoadCb: (() => void) | null = null;
    const mockIframe = {
      contentDocument: { readyState: 'loading', contentType: 'application/pdf' },
      contentWindow: { focus: vi.fn(), print: printSpy },
      addEventListener: (_ev: string, cb: () => void) => {
        onLoadCb = cb;
      },
      removeEventListener: vi.fn(),
    } as unknown as HTMLIFrameElement;

    const jobPromise = dispatchNativePrintJob({
      allImagesOnly: false,
      entries: [entry],
      activeEntry: entry,
      pdfIframe: mockIframe,
      pdfIframeLoaded: false,
    });
    expect(printSpy).not.toHaveBeenCalled();
    onLoadCb!();
    expect(await jobPromise).toBe('invoked');
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Fallback to new tab when inline PDF frame fails/cannot print
    const openPrint = vi.fn();
    vi.stubGlobal('window', { open: vi.fn(() => ({ focus: vi.fn(), print: openPrint })) });
    const failingIframe = {
      contentDocument: { readyState: 'complete', contentType: 'text/html', body: { children: [] } },
      contentWindow: { focus: vi.fn(), print: vi.fn() },
    } as unknown as HTMLIFrameElement;
    expect(
      await dispatchNativePrintJob({
        allImagesOnly: false,
        entries: [entry],
        activeEntry: entry,
        pdfIframe: failingIframe,
        pdfIframeLoaded: true,
      }),
    ).toBe('opened_tab');
    expect(openPrint).toHaveBeenCalledTimes(1);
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
});
