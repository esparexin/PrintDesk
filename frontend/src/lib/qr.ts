import QRCode from 'qrcode';

/**
 * Generates an offline PNG data URL for a shop's permanent public storefront link.
 */
export function generateShopQrDataUrl(publicUrl: string): Promise<string> {
  return QRCode.toDataURL(publicUrl, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
  });
}

/**
 * Generates a vector SVG markup string for high-resolution QR printing.
 */
export function generateShopQrSvg(publicUrl: string): Promise<string> {
  return QRCode.toString(publicUrl, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'M',
  });
}
