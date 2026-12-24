import { generateShopQrMatrix } from '../qr';
import { renderShopPosterToCanvas } from './posterCanvasRenderer';
import {
  getPosterPaperSpec,
  getPosterTheme,
  POSTER_EXPORT_DPI,
  type PosterExportFormat,
  type PosterPaperSizeId,
  type PosterThemeId,
} from './posterConfig';
import {
  buildSinglePagePdfFromJpeg,
  buildSinglePagePdfFromRgb,
  extractRgbBytesFromRgba,
  injectPngDpiMetadata,
} from './posterExportEncoders';

export interface ExportShopPosterInput {
  shopName: string;
  shopSlug: string;
  publicUrl: string;
  themeId: PosterThemeId;
  paperSize: PosterPaperSizeId;
  format: PosterExportFormat;
  signal?: AbortSignal | undefined;
}

export interface GeneratedPosterAsset {
  blob: Blob;
  filename: string;
  mimeType: string;
  widthPx: number;
  heightPx: number;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Unable to encode ${mimeType} poster output.`));
      },
      mimeType,
      quality,
    );
  });
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Poster export cancelled.', 'AbortError');
  }
}

/**
 * Generates a print-ready 300 DPI PNG (with pHYs DPI metadata) or physical-size PDF client-side.
 */
export async function generateShopPosterAsset(
  input: ExportShopPosterInput,
): Promise<GeneratedPosterAsset> {
  assertNotAborted(input.signal);
  const theme = getPosterTheme(input.themeId);
  const paper = getPosterPaperSpec(input.paperSize);
  const qrMatrix = await generateShopQrMatrix(input.publicUrl, 'M');
  assertNotAborted(input.signal);

  const canvas = document.createElement('canvas');
  try {
    await renderShopPosterToCanvas({
      canvas,
      shopName: input.shopName,
      qrMatrix,
      theme,
      paper,
    });
    assertNotAborted(input.signal);

    const filename = `${input.shopSlug}-qr-poster-${paper.id}-${theme.id}.${input.format}`;
    if (input.format === 'png') {
      const rawPngBlob = await canvasToBlob(canvas, 'image/png');
      const pngBytes = new Uint8Array(await rawPngBlob.arrayBuffer());
      const withDpi = injectPngDpiMetadata(pngBytes, POSTER_EXPORT_DPI);
      const buffer = withDpi.buffer.slice(
        withDpi.byteOffset,
        withDpi.byteOffset + withDpi.byteLength,
      ) as ArrayBuffer;
      return {
        blob: new Blob([buffer], { type: 'image/png' }),
        filename,
        mimeType: 'image/png',
        widthPx: paper.widthPx,
        heightPx: paper.heightPx,
      };
    }

    let pdfBytes: Uint8Array;
    if (typeof CompressionStream !== 'undefined') {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      const imageData = ctx.getImageData(0, 0, paper.widthPx, paper.heightPx);
      const rgbBytes = extractRgbBytesFromRgba(imageData.data);
      pdfBytes = await buildSinglePagePdfFromRgb({
        rgbBytes,
        widthPx: paper.widthPx,
        heightPx: paper.heightPx,
        widthPt: paper.widthPt,
        heightPt: paper.heightPt,
      });
    } else {
      const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.96);
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      pdfBytes = buildSinglePagePdfFromJpeg({
        jpegBytes,
        widthPx: paper.widthPx,
        heightPx: paper.heightPx,
        widthPt: paper.widthPt,
        heightPt: paper.heightPt,
      });
    }

    const pdfBuffer = pdfBytes.buffer.slice(
      pdfBytes.byteOffset,
      pdfBytes.byteOffset + pdfBytes.byteLength,
    ) as ArrayBuffer;
    return {
      blob: new Blob([pdfBuffer], { type: 'application/pdf' }),
      filename,
      mimeType: 'application/pdf',
      widthPx: paper.widthPx,
      heightPx: paper.heightPx,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Triggers a cross-platform file download (desktop, Android Chrome, and iOS Safari compatible).
 */
export function triggerPosterBlobDownload(asset: GeneratedPosterAsset): void {
  const objectUrl = URL.createObjectURL(asset.blob);
  const anchor = document.createElement('a');
  const supportsDownload = typeof anchor.download === 'string';
  if (supportsDownload) {
    anchor.href = objectUrl;
    anchor.download = asset.filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } else {
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
  }
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

/**
 * Convenience action generating and downloading the customized shop poster on demand.
 */
export async function exportShopPoster(
  input: ExportShopPosterInput,
): Promise<GeneratedPosterAsset> {
  const asset = await generateShopPosterAsset(input);
  triggerPosterBlobDownload(asset);
  return asset;
}
