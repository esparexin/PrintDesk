import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OperatorOrderDetailDto } from '@printdesk/contracts';
import {
  buildCustomerImagePrintHtml,
  printImageBatchViaIframe,
  printPdfIframeElement,
  printPdfViaIframe,
} from '../lib/print/nativePrintRunner';
import {
  classifySelectedPrintFiles,
  collectPrintableImages,
  executeDirectOrderPrint,
  filterPrintableOrderFiles,
  loadSinglePrintableEntry,
  printLoadedEntriesInOrder,
  printSingleLoadedEntry,
  revokeLoadedPrintUrls,
  type LoadedPrintFileEntry,
} from '../lib/print/printWorkspaceState';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const makeFile = (
  id: string,
  originalFilename: string,
  extension: OperatorOrderDetailDto['files'][number]['extension'],
  mimeType: OperatorOrderDetailDto['files'][number]['mimeType'],
  scanStatus: OperatorOrderDetailDto['files'][number]['scanStatus'] = 'CLEAN',
): OperatorOrderDetailDto['files'][number] => ({
  id,
  assetId: `as_${id}`,
  originalFilename,
  extension,
  mimeType,
  sizeBytes: 120_000,
  stage: scanStatus === 'CLEAN' || scanStatus === 'VALIDATED' ? 'originals' : null,
  scanStatus,
  failureReason: null,
});

const SAMPLE_ORDER: OperatorOrderDetailDto = {
  id: 'ord_1',
  shopId: 'shop_1',
  orderNumber: 'PD-1012',
  customerName: 'Kalyan Rao',
  status: 'RECEIVED',
  downloadAuthorized: false,
  downloadConsentUpdatedAt: null,
  filesCount: 4,
  storageCleanupStatus: 'NONE',
  uploadCompletedAt: '2026-12-12T10:00:00.000Z',
  expiresAt: '2026-12-13T10:00:00.000Z',
  createdAt: '2026-12-12T10:00:00.000Z',
  printInstructions: '3 copies, 4x6 landscape black and white duplex actual size',
  files: [
    makeFile('f1', 'photo.png', 'png', 'image/png', 'VALIDATED'),
    makeFile('f2', 'doc.pdf', 'pdf', 'application/pdf', 'CLEAN'),
    makeFile('f3', 'scan-pending.jpg', 'jpg', 'image/jpeg', 'PENDING_SCAN'),
    makeFile('f4', 'raw-phone.heic', 'heic', 'image/heic', 'CLEAN'),
  ],
};

describe('phase 08 direct native PDF and image printing behavior', () => {
  it('gates printable files strictly by clean status, expiry, and format support', () => {
    const active = filterPrintableOrderFiles(SAMPLE_ORDER.files, ['f1', 'f2', 'f3', 'f4'], false);
    expect(active.map((f) => f.id)).toEqual(['f1', 'f2', 'f4']);
    expect(filterPrintableOrderFiles(SAMPLE_ORDER.files, ['f1', 'f2'], true)).toEqual([]);

    const mixed = classifySelectedPrintFiles(active);
    expect(mixed.allImagesOnly).toBe(false);
    expect(mixed.pdfFiles.map((f) => f.id)).toEqual(['f2']);

    const imgsOnly = classifySelectedPrintFiles([SAMPLE_ORDER.files[0]!]);
    expect(imgsOnly.allImagesOnly).toBe(true);
  });

  it('handles authorized blob loading, unsupported formats, expiry/403 errors, abort, and revocation', async () => {
    const heicEntry = await loadSinglePrintableEntry(
      'shop_1',
      'ord_1',
      SAMPLE_ORDER.files[3]!,
      new AbortController().signal,
    );
    expect(heicEntry.status).toBe('unsupported');
    expect(heicEntry.objectUrl).toBeNull();

    const abortedCtrl = new AbortController();
    abortedCtrl.abort();
    const aborted = await loadSinglePrintableEntry(
      'shop_1',
      'ord_1',
      SAMPLE_ORDER.files[1]!,
      abortedCtrl.signal,
    );
    expect(aborted.status).toBe('error');
    expect(aborted.error).toBeNull();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ code: 'FORBIDDEN', message: 'Files expired' }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    const forbidden = await loadSinglePrintableEntry(
      'shop_1',
      'ord_1',
      SAMPLE_ORDER.files[1]!,
      new AbortController().signal,
    );
    expect(forbidden.status).toBe('error');
    expect(forbidden.error).toContain('Files expired');

    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:printdesk-mock/1');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        }),
      ),
    );
    const okEntry = await loadSinglePrintableEntry(
      'shop_1',
      'ord_1',
      SAMPLE_ORDER.files[0]!,
      new AbortController().signal,
    );
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(okEntry.status).toBe('ready');
    expect(okEntry.objectUrl).toBe('blob:printdesk-mock/1');

    revokeLoadedPrintUrls([okEntry]);
    expect(revokeSpy).toHaveBeenCalledWith('blob:printdesk-mock/1');
  });

  it('builds watermark-free customer print HTML and fails closed on expired/unsupported direct prints', async () => {
    const entries: LoadedPrintFileEntry[] = [
      { file: SAMPLE_ORDER.files[0]!, status: 'ready', objectUrl: 'blob:img/1', error: null },
    ];
    const imgs = collectPrintableImages(entries);
    expect(imgs).toHaveLength(1);

    const html = buildCustomerImagePrintHtml([
      ...imgs,
      { id: 'f_extra', originalFilename: 'p2.png', objectUrl: 'blob:img/2' },
    ]);
    expect(html).not.toContain('@page');
    expect(html).not.toContain('grayscale');
    expect(html).toContain('object-fit: contain');
    expect(html).toContain('page-break');
    expect(html).not.toContain('PrintDesk');
    expect(html).not.toContain('Palnadu');

    const landscapeHtml = buildCustomerImagePrintHtml(imgs, { widthMm: 297, heightMm: 210 });
    expect(landscapeHtml).toContain('@page { size: 297mm 210mm; margin: 0; }');
    expect(landscapeHtml).toContain('width: 297mm;');
    expect(landscapeHtml).toContain('height: 210mm;');

    expect(printPdfIframeElement(null)).toBe('unsupported');
    expect(
      printPdfIframeElement({
        contentWindow: {
          focus: () => undefined,
          print: () => {
            throw new Error('Blocked');
          },
        },
      } as unknown as HTMLIFrameElement),
    ).toBe('failed');
    expect(
      printPdfIframeElement({
        contentWindow: { focus: () => undefined, print: () => undefined },
      } as unknown as HTMLIFrameElement),
    ).toBe('invoked');
    expect(
      printPdfIframeElement({
        get contentDocument() {
          throw new Error('Cross-origin pdf.js');
        },
        contentWindow: { focus: () => undefined, print: () => undefined },
      } as unknown as HTMLIFrameElement),
    ).toBe('invoked');
    const openSpy = vi.fn(() => ({ focus: vi.fn(), print: vi.fn() }));
    vi.stubGlobal('window', { open: openSpy });
    expect(await printPdfViaIframe('blob:pdf/no-tab-fallback')).toBe('unsupported');
    expect(openSpy).not.toHaveBeenCalled();
    expect(await printImageBatchViaIframe(imgs)).toBe('unsupported');
    expect(await printLoadedEntriesInOrder(entries)).toBe('unsupported');

    const expiredPrint = await executeDirectOrderPrint({
      shopId: 'shop_1',
      orderId: 'ord_1',
      files: SAMPLE_ORDER.files,
      selectedFileIds: ['f1'],
      orderExpired: true,
      signal: new AbortController().signal,
    });
    expect(expiredPrint.launched).toBe(false);
    expect(expiredPrint.errorMessage).toContain('Order expired');

    const heicOnly = await executeDirectOrderPrint({
      shopId: 'shop_1',
      orderId: 'ord_1',
      files: SAMPLE_ORDER.files,
      selectedFileIds: ['f4'],
      orderExpired: false,
      signal: new AbortController().signal,
    });
    expect(heicOnly.launched).toBe(false);
    expect(heicOnly.errorMessage).toContain('HEIC preview/printing');

    const singleExpired = await printSingleLoadedEntry(entries[0]!, true);
    expect(singleExpired.launched).toBe(false);
    expect(singleExpired.errorMessage).toContain('Order expired');

    const heicEntry: LoadedPrintFileEntry = {
      file: SAMPLE_ORDER.files[3]!,
      status: 'ready',
      objectUrl: 'blob:img/heic',
      error: null,
    };
    const singleUnsupported = await printSingleLoadedEntry(heicEntry, false);
    expect(singleUnsupported.launched).toBe(false);
    expect(singleUnsupported.errorMessage).toContain(
      'Selected file cannot be printed directly in this browser.',
    );
  });
});
