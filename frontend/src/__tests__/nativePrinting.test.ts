import { describe, expect, it, vi } from 'vitest';
import type { OperatorOrderDetailDto } from '@printdesk/contracts';
import {
  buildCustomerImagePrintHtml,
  printImageBatchViaIframe,
  printPdfIframeElement,
} from '../lib/print/nativePrintRunner';
import {
  classifySelectedPrintFiles,
  deriveInitialPrintPreferences,
  getPaperFrameMetrics,
  validatePrintPreferences,
} from '../lib/print/printPreferences';
import {
  collectPrintableImages,
  derivePrintWorkspacePhase,
  filterPrintableOrderFiles,
  getPrintPrimaryCtaLabel,
  loadSinglePrintableEntry,
  revokeLoadedPrintUrls,
  type LoadedPrintFileEntry,
} from '../lib/print/printWorkspaceState';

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
  stage: scanStatus === 'CLEAN' ? 'originals' : null,
  scanStatus,
  failureReason: null,
});

const SAMPLE_ORDER: OperatorOrderDetailDto = {
  id: 'ord_1',
  shopId: 'shop_1',
  orderNumber: 'PD-1012',
  customerName: 'Kalyan Rao',
  status: 'RECEIVED',
  filesCount: 4,
  storageCleanupStatus: 'NONE',
  uploadCompletedAt: '2026-12-12T10:00:00.000Z',
  expiresAt: '2026-12-13T10:00:00.000Z',
  createdAt: '2026-12-12T10:00:00.000Z',
  printInstructions: '3 copies, 4x6 landscape black and white duplex actual size',
  files: [
    makeFile('f1', 'photo.png', 'png', 'image/png', 'CLEAN'),
    makeFile('f2', 'doc.pdf', 'pdf', 'application/pdf', 'CLEAN'),
    makeFile('f3', 'scan-pending.jpg', 'jpg', 'image/jpeg', 'PENDING_SCAN'),
    makeFile('f4', 'raw-phone.heic', 'heic', 'image/heic', 'CLEAN'),
  ],
};

describe('phase 08 native PDF and image printing behavior', () => {
  it('derives, validates, and measures print preferences safely', () => {
    const parsed = deriveInitialPrintPreferences(SAMPLE_ORDER.printInstructions);
    expect(parsed).toEqual({
      paperSize: 'PHOTO_4X6',
      orientation: 'LANDSCAPE',
      scaling: 'ACTUAL_SIZE',
      colorMode: 'MONOCHROME',
      duplex: 'DOUBLE_SIDED',
      copies: 3,
    });
    expect(validatePrintPreferences({ ...parsed, copies: 500 }).copies).toBe(99);
    expect(validatePrintPreferences({ ...parsed, copies: -3 }).copies).toBe(1);
    expect(getPaperFrameMetrics(parsed)).toEqual({
      aspectRatio: '152.4 / 101.6',
      cssPageSize: '4in 6in landscape',
      marginMm: 2,
    });
  });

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

  it('builds watermark-free customer print HTML and handles iframe launch/failure safely', async () => {
    const entries: LoadedPrintFileEntry[] = [
      { file: SAMPLE_ORDER.files[0]!, status: 'ready', objectUrl: 'blob:img/1', error: null },
    ];
    const imgs = collectPrintableImages(entries);
    expect(imgs).toHaveLength(1);

    const prefs = deriveInitialPrintPreferences('A4 portrait fit');
    const html = buildCustomerImagePrintHtml(
      [...imgs, { id: 'f_extra', originalFilename: 'p2.png', objectUrl: 'blob:img/2' }],
      { ...prefs, colorMode: 'MONOCHROME' },
    );
    expect(html).toContain('@page { size: A4 portrait; margin: 8mm; }');
    expect(html).toContain('grayscale(100%)');
    expect(html).toContain('page-break');
    expect(html).not.toContain('PrintDesk');
    expect(html).not.toContain('Palnadu');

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
    expect(await printImageBatchViaIframe(imgs, prefs)).toBe('unsupported'); // No DOM document in node vitest

    expect(derivePrintWorkspacePhase(entries, true, 'ready')).toBe('expired');
    expect(getPrintPrimaryCtaLabel('awaiting_confirmation', true, 1, 'photo.png')).toBe(
      'Retry Print',
    );
    expect(getPrintPrimaryCtaLabel('ready', false, 1, 'doc.pdf')).toBe('Print doc.pdf');
    vi.restoreAllMocks();
  });
});
