import { BRANDING_ASSETS, BRANDING_METRICS } from '../branding';
import type { ShopQrMatrix } from '../qr';
import {
  drawCenteredIconRow,
  drawCrispQrMatrix,
  drawLogoWithOptionalGrayscale,
  drawSlashedPhoneIcon,
  drawSlashedWhatsappIcon,
  fillRoundedRect,
  wrapPosterLines,
} from './posterCanvasPrimitives';
import { POSTER_COPY, type PosterPaperSpec, type PosterThemeDefinition } from './posterConfig';
import { ensurePosterTeluguFontsLoaded, POSTER_FONT_FAMILY } from './posterFonts';

let logoImagePromise: Promise<HTMLImageElement> | null = null;

function loadPalnaduLogoImage(): Promise<HTMLImageElement> {
  if (logoImagePromise) return logoImagePromise;
  logoImagePromise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      logoImagePromise = null;
      reject(new Error('Failed to load official Palnadu.dev logo asset.'));
    };
    img.src = BRANDING_ASSETS.palnaduLogoPng;
  });
  return logoImagePromise;
}

/**
 * Renders a 300 DPI print-ready Telugu shop QR poster onto an offscreen HTMLCanvasElement.
 */
export async function renderShopPosterToCanvas(input: {
  canvas: HTMLCanvasElement;
  shopName: string;
  qrMatrix: ShopQrMatrix;
  theme: PosterThemeDefinition;
  paper: PosterPaperSpec;
}): Promise<void> {
  const [, logoImg] = await Promise.all([ensurePosterTeluguFontsLoaded(), loadPalnaduLogoImage()]);

  const { canvas, shopName, qrMatrix, theme, paper } = input;
  canvas.width = paper.widthPx;
  canvas.height = paper.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  const W = paper.widthPx;
  const H = paper.heightPx;
  const u = W / 100;

  ctx.fillStyle = theme.paperBg;
  ctx.fillRect(0, 0, W, H);

  const margin = 4.2 * u;
  const cardW = W - margin * 2;
  fillRoundedRect(ctx, margin, margin, cardW, H - margin * 2, 2.2 * u, theme.paperBg, {
    color: theme.border,
    width: 0.45 * u,
  });

  const pad = 3.2 * u;
  const innerX = margin + pad;
  const innerW = cardW - pad * 2;
  const centerX = W / 2;

  const headerY = margin + pad;
  const headerH = 31 * u;
  fillRoundedRect(ctx, innerX, headerY, innerW, headerH, 2 * u, theme.tintBg, {
    color: theme.border,
    width: 0.35 * u,
  });
  fillRoundedRect(
    ctx,
    centerX - 8 * u,
    headerY + 2.4 * u,
    16 * u,
    1.1 * u,
    0.55 * u,
    theme.primary,
  );

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shopFontPx = shopName.trim().length > 26 ? 4.3 * u : 5.1 * u;
  ctx.font = `700 ${shopFontPx}px ${POSTER_FONT_FAMILY}`;
  ctx.fillStyle = theme.text;
  const shopLines = wrapPosterLines(ctx, shopName, innerW - 4 * u, 2);
  const shopStartY = shopLines.length > 1 ? headerY + 7.2 * u : headerY + 8.2 * u;
  shopLines.forEach((line, idx) => {
    ctx.fillText(line, centerX, shopStartY + idx * (shopFontPx * 1.15));
  });

  ctx.font = `700 ${7.8 * u}px ${POSTER_FONT_FAMILY}`;
  ctx.fillStyle = theme.primary;
  ctx.fillText(POSTER_COPY.headline, centerX, headerY + 18.2 * u);

  ctx.font = `600 ${4.3 * u}px ${POSTER_FONT_FAMILY}`;
  ctx.fillStyle = theme.text;
  ctx.fillText(POSTER_COPY.subtitle, centerX, headerY + 26.2 * u);

  const qrFrameSize = 51 * u;
  const qrFrameX = centerX - qrFrameSize / 2;
  const qrFrameY = headerY + headerH + 4.8 * u;
  fillRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 2.2 * u, theme.qrLight, {
    color: theme.border,
    width: 0.45 * u,
  });
  const qrInset = 1.6 * u;
  drawCrispQrMatrix(
    ctx,
    qrMatrix,
    qrFrameX + qrInset,
    qrFrameY + qrInset,
    qrFrameSize - qrInset * 2,
    theme,
  );

  const pillW = 74 * u;
  const pillH = 7.4 * u;
  const pillY = qrFrameY + qrFrameSize + 2.6 * u;
  fillRoundedRect(ctx, centerX - pillW / 2, pillY, pillW, pillH, pillH / 2, theme.secondary);
  ctx.font = `700 ${3.9 * u}px ${POSTER_FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(POSTER_COPY.qrInstruction, centerX, pillY + pillH / 2 + 0.15 * u);

  const footerH = 12 * u;
  const footerTop = H - margin - pad - footerH;
  const hlH = 19.5 * u;
  const hlY = footerTop - 3.2 * u - hlH;
  fillRoundedRect(ctx, innerX, hlY, innerW, hlH, 2 * u, theme.highlightBg, {
    color: theme.highlightBorder,
    width: 0.45 * u,
  });

  drawCenteredIconRow(
    ctx,
    centerX,
    hlY + 6.2 * u,
    5.4 * u,
    1.8 * u,
    POSTER_COPY.noWhatsappText,
    `700 ${5.2 * u}px ${POSTER_FONT_FAMILY}`,
    theme.secondary,
    (ix, iy, sz) => drawSlashedWhatsappIcon(ctx, ix, iy, sz, theme),
  );
  drawCenteredIconRow(
    ctx,
    centerX,
    hlY + 13.8 * u,
    4.6 * u,
    1.5 * u,
    POSTER_COPY.noPhoneText,
    `700 ${3.9 * u}px ${POSTER_FONT_FAMILY}`,
    theme.text,
    (ix, iy, sz) => drawSlashedPhoneIcon(ctx, ix, iy, sz, theme),
  );

  ctx.beginPath();
  ctx.moveTo(innerX, footerTop);
  ctx.lineTo(innerX + innerW, footerTop);
  ctx.lineWidth = 0.25 * u;
  ctx.strokeStyle = theme.border;
  ctx.stroke();

  ctx.font = `600 ${2.5 * u}px ${POSTER_FONT_FAMILY}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'center';
  ctx.fillText(POSTER_COPY.poweredBy.toUpperCase(), centerX, footerTop + 2.8 * u);

  const logoH = 6.2 * u;
  const logoW = logoH * (BRANDING_METRICS.palnaduLogo.width / BRANDING_METRICS.palnaduLogo.height);
  drawLogoWithOptionalGrayscale(
    ctx,
    logoImg,
    centerX - logoW / 2,
    footerTop + 4.8 * u,
    logoW,
    logoH,
    theme.monochrome,
  );
}
