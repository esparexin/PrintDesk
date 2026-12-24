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
