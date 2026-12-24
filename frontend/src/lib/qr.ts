/**
 * Options for shop storefront QR rendering.
 */
export interface ShopQrRenderOptions {
  width?: number | undefined;
  margin?: number | undefined;
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' | undefined;
}

/**
 * Boolean module matrix representation for crisp vector/canvas QR rendering.
 */
export interface ShopQrMatrix {
  size: number;
  modules: Uint8Array;
}

/**
 * Generates an offline PNG data URL for a shop's permanent public storefront link.
 */
export async function generateShopQrDataUrl(
  publicUrl: string,
  options: ShopQrRenderOptions = {},
): Promise<string> {
  const QRCode = (await import('qrcode')).default;
  return QRCode.toDataURL(publicUrl, {
    width: options.width ?? 320,
    margin: options.margin ?? 2,
    errorCorrectionLevel: options.errorCorrectionLevel ?? 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });
}

/**
 * Generates a vector SVG markup string for high-resolution QR printing.
 */
export async function generateShopQrSvg(
  publicUrl: string,
  options: ShopQrRenderOptions = {},
): Promise<string> {
  const QRCode = (await import('qrcode')).default;
  return QRCode.toString(publicUrl, {
    type: 'svg',
    margin: options.margin ?? 2,
    errorCorrectionLevel: options.errorCorrectionLevel ?? 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });
}

/**
 * Generates a raw QR module matrix lazily for crisp pixel-aligned canvas and SVG poster rendering.
 */
export async function generateShopQrMatrix(
  publicUrl: string,
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H' = 'M',
): Promise<ShopQrMatrix> {
  const QRCode = (await import('qrcode')).default;
  const qr = QRCode.create(publicUrl, { errorCorrectionLevel });
  return {
    size: qr.modules.size,
    modules: new Uint8Array(qr.modules.data),
  };
}

/** Triggers a browser download for a data URL or object URL. */
export function triggerQrDownload(href: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
}

/** Generates and downloads a shop storefront QR SVG cleanly. */
export async function downloadShopQrSvgFile(publicUrl: string, shopSlug: string): Promise<void> {
  const svg = await generateShopQrSvg(publicUrl);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  triggerQrDownload(url, `${shopSlug}-qr.svg`);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
