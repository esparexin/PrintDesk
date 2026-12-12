import type { PrintPreferences } from '@printdesk/contracts';
import { getPaperFrameMetrics } from './printPreferences';

export interface PrintableImageSource {
  id: string;
  originalFilename: string;
  objectUrl: string;
}

export type PrintLaunchOutcome = 'invoked' | 'unsupported' | 'failed';

/**
 * Generates an isolated, watermark-free customer image print HTML document honoring @page rules.
 * Strictly excludes PrintDesk logos, UI headers/footers, URLs, and watermarks.
 */
export function buildCustomerImagePrintHtml(
  images: readonly PrintableImageSource[],
  prefs: PrintPreferences,
): string {
  const { cssPageSize, marginMm } = getPaperFrameMetrics(prefs);
  const isActual = prefs.scaling === 'ACTUAL_SIZE';
  const sizeCss = isActual
    ? 'width: auto; height: auto; max-width: 100%; max-height: 100%; object-fit: none;'
    : 'width: 100%; height: 100%; max-width: 100%; max-height: 100%; object-fit: contain;';
  const filterRule = prefs.colorMode === 'MONOCHROME' ? 'grayscale(100%)' : 'none';

  const pagesMarkup = images
    .map((img, idx) => {
      const breakClass = idx < images.length - 1 ? ' page-break' : '';
      const escapedUrl = img.objectUrl.replace(/"/g, '&quot;');
      const escapedAlt = img.originalFilename.replace(/[<>"&]/g, '');
      return `<section class="sheet${breakClass}"><img src="${escapedUrl}" alt="${escapedAlt}" /></section>`;
    })
    .join('');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: ${cssPageSize}; margin: ${marginMm}mm; }
  html, body { margin: 0; padding: 0; background: #ffffff; }
  .sheet {
    width: 100%;
    height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    box-sizing: border-box;
  }
  .page-break { page-break-after: always; break-after: page; }
  img {
    ${sizeCss}
    filter: ${filterRule};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
</style>
</head>
<body>${pagesMarkup}</body>
</html>`;
}

function waitForImagesLoaded(doc: Document): Promise<void> {
  const imgs = Array.from(doc.querySelectorAll('img'));
  if (imgs.length === 0) return Promise.resolve();
  return Promise.all(
    imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise<void>((resolve, reject) => {
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener(
          'error',
          () => reject(new Error('Image failed to decode for print.')),
          {
            once: true,
          },
        );
      });
    }),
  ).then(() => undefined);
}

/** Triggers native browser print on an isolated off-screen HTML iframe (zero app chrome). */
export async function printImageBatchViaIframe(
  images: readonly PrintableImageSource[],
  prefs: PrintPreferences,
): Promise<PrintLaunchOutcome> {
  if (typeof document === 'undefined' || images.length === 0) return 'unsupported';
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText =
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
  document.body.appendChild(iframe);

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  try {
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !win || typeof win.print !== 'function') {
      cleanup();
      return 'unsupported';
    }
    doc.open();
    doc.write(buildCustomerImagePrintHtml(images, prefs));
    doc.close();
    await waitForImagesLoaded(doc);
    win.addEventListener('afterprint', cleanup, { once: true });
    globalThis.setTimeout(cleanup, 60_000);
    win.focus();
    win.print();
    return 'invoked';
  } catch {
    cleanup();
    return 'failed';
  }
}

/** Attempts native browser print on an already-loaded same-origin PDF preview iframe. */
export function printPdfIframeElement(iframe: HTMLIFrameElement | null): PrintLaunchOutcome {
  if (!iframe) return 'unsupported';
  try {
    const win = iframe.contentWindow;
    if (!win || typeof win.print !== 'function') return 'unsupported';
    win.focus();
    win.print();
    return 'invoked';
  } catch {
    return 'failed';
  }
}
