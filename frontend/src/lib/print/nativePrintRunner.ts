import type { SheetCanvasSpec } from '@printdesk/contracts';

type PrintSheetSize = Pick<SheetCanvasSpec, 'widthMm' | 'heightMm'>;

export interface PrintableImageSource {
  id: string;
  originalFilename: string;
  objectUrl: string;
}

export type PrintLaunchOutcome = 'invoked' | 'opened_tab' | 'unsupported' | 'failed';

/**
 * Generates an isolated, watermark-free customer image print HTML document.
 * Preserves natural image proportions and leaves paper/margin/color/copies to the native print dialog.
 */
export function buildCustomerImagePrintHtml(
  images: readonly PrintableImageSource[],
  sheetSize?: PrintSheetSize,
): string {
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
  html, body { margin: 0; padding: 0; background: #ffffff; }
  .sheet {
    width: 100%;
    height: 99vh;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    box-sizing: border-box;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .page-break { page-break-after: always; break-after: page; }
  img {
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }
  ${
    sheetSize
      ? `@page { size: ${sheetSize.widthMm}mm ${sheetSize.heightMm}mm; margin: 0; }
  .sheet, .sheet img {
    width: ${sheetSize.widthMm}mm;
    height: ${sheetSize.heightMm}mm;
    max-width: none;
    max-height: none;
  }`
      : ''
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
  sheetSize?: PrintSheetSize,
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
    doc.write(buildCustomerImagePrintHtml(images, sheetSize));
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

/** Waits briefly for a PDF iframe to finish loading before triggering native print. */
export async function waitForPdfIframeReady(
  iframe: HTMLIFrameElement | null,
  timeoutMs = 2500,
): Promise<boolean> {
  if (!iframe) return false;
  try {
    if (iframe.contentDocument?.readyState !== 'loading') return true;
  } catch {
    return true;
  }
  return new Promise<boolean>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      globalThis.clearTimeout(timer);
      iframe.removeEventListener?.('load', finish);
      resolve(true);
    };
    const timer = globalThis.setTimeout(finish, timeoutMs);
    iframe.addEventListener?.('load', finish, { once: true });
  });
}

/** Opens a standalone PDF object URL tab when inline iframe printing is unsupported. */
export function openPdfInNewTabForPrint(objectUrl: string): PrintLaunchOutcome {
  if (typeof window === 'undefined' || typeof window.open !== 'function') return 'unsupported';
  try {
    const win = window.open(objectUrl, '_blank', 'noopener');
    if (!win) return 'failed';
    win.focus?.();
    if (typeof win.print === 'function') win.print();
    return 'opened_tab';
  } catch {
    return 'failed';
  }
}

/** Attempts native browser print on an already-loaded same-origin PDF preview iframe. */
export function printPdfIframeElement(iframe: HTMLIFrameElement | null): PrintLaunchOutcome {
  if (!iframe) return 'unsupported';
  try {
    const doc = iframe.contentDocument;
    if (doc?.contentType === 'text/html' && doc.body && doc.body.children.length === 0) {
      return 'unsupported';
    }
    const win = iframe.contentWindow;
    if (!win || typeof win.print !== 'function') return 'unsupported';
    win.focus();
    win.print();
    return 'invoked';
  } catch {
    return 'failed';
  }
}

/** Triggers native browser print on a temporary off-screen PDF iframe, falling back to a new tab. */
export async function printPdfViaIframe(objectUrl: string): Promise<PrintLaunchOutcome> {
  if (typeof document === 'undefined') return 'unsupported';
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText =
    'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
  iframe.src = objectUrl;
  document.body.appendChild(iframe);

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  try {
    await waitForPdfIframeReady(iframe);
    const outcome = printPdfIframeElement(iframe);
    if (outcome === 'invoked') {
      iframe.contentWindow?.addEventListener('afterprint', cleanup, { once: true });
      globalThis.setTimeout(cleanup, 60_000);
      return 'invoked';
    }
    cleanup();
    return openPdfInNewTabForPrint(objectUrl);
  } catch {
    cleanup();
    return openPdfInNewTabForPrint(objectUrl);
  }
}
