import type { ShopQrMatrix } from '../qr';
import {
  POSTER_QR_QUIET_ZONE_MODULES,
  POSTER_WHATSAPP_BUBBLE_PATH,
  type PosterThemeDefinition,
} from './posterConfig';

export function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: { color: string; width: number },
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = stroke.width;
    ctx.strokeStyle = stroke.color;
    ctx.stroke();
  }
}

export function wrapPosterLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Shop'];
  const lines: string[] = [];
  let current = words[0]!;
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (lines.length + 1 < maxLines) {
      lines.push(current);
      current = words[i]!;
    } else {
      current = `${current} ${words[i]}`;
    }
  }
  lines.push(current);
  const lastIdx = lines.length - 1;
  while (ctx.measureText(lines[lastIdx]!).width > maxWidth && lines[lastIdx]!.length > 4) {
    lines[lastIdx] = `${lines[lastIdx]!.slice(0, -2)}…`;
  }
  return lines;
}

function drawIconSlash(ctx: CanvasRenderingContext2D, haloColor: string, slashColor: string): void {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(3.5, 3.5);
  ctx.lineTo(20.5, 20.5);
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = haloColor;
  ctx.stroke();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = slashColor;
  ctx.stroke();
}

export function drawSlashedWhatsappIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  theme: PosterThemeDefinition,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = theme.whatsappBubble;
  ctx.fill(new Path2D(POSTER_WHATSAPP_BUBBLE_PATH));
  drawIconSlash(ctx, theme.highlightBg, theme.slashColor);
  ctx.restore();
}

export function drawSlashedPhoneIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  theme: PosterThemeDefinition,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.beginPath();
  ctx.roundRect(6.5, 2.5, 11, 19, 2.2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.primary;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10, 18);
  ctx.lineTo(14, 18);
  ctx.lineCap = 'round';
  ctx.stroke();
  drawIconSlash(ctx, theme.highlightBg, theme.slashColor);
  ctx.restore();
}

export function drawCenteredIconRow(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  iconSize: number,
  gap: number,
  text: string,
  font: string,
  color: string,
  drawIcon: (x: number, y: number, size: number) => void,
): void {
  ctx.font = font;
  const textW = ctx.measureText(text).width;
  const totalW = iconSize + gap + textW;
  const startX = centerX - totalW / 2;
  drawIcon(startX, centerY - iconSize / 2, iconSize);
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.fillText(text, startX + iconSize + gap, centerY + 0.1 * iconSize);
  ctx.textAlign = 'center';
}

export function drawCrispQrMatrix(
  ctx: CanvasRenderingContext2D,
  matrix: ShopQrMatrix,
  boxX: number,
  boxY: number,
  boxSize: number,
  theme: PosterThemeDefinition,
): void {
  const totalModules = matrix.size + POSTER_QR_QUIET_ZONE_MODULES * 2;
  const modulePx = Math.max(1, Math.floor(boxSize / totalModules));
  const renderedSize = modulePx * totalModules;
  const originX = Math.round(boxX + (boxSize - renderedSize) / 2);
  const originY = Math.round(boxY + (boxSize - renderedSize) / 2);
  ctx.fillStyle = theme.qrLight;
  ctx.fillRect(originX, originY, renderedSize, renderedSize);
  ctx.fillStyle = theme.qrDark;
  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (matrix.modules[row * matrix.size + col]) {
        ctx.fillRect(
          originX + (col + POSTER_QR_QUIET_ZONE_MODULES) * modulePx,
          originY + (row + POSTER_QR_QUIET_ZONE_MODULES) * modulePx,
          modulePx,
          modulePx,
        );
      }
    }
  }
}

export function drawLogoWithOptionalGrayscale(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  monochrome: boolean,
): void {
  if (!monochrome) {
    ctx.drawImage(logo, x, y, w, h);
    return;
  }
  const tmp = document.createElement('canvas');
  tmp.width = Math.round(w);
  tmp.height = Math.round(h);
  const tctx = tmp.getContext('2d');
  if (!tctx) {
    ctx.drawImage(logo, x, y, w, h);
    return;
  }
  tctx.drawImage(logo, 0, 0, tmp.width, tmp.height);
  const imgData = tctx.getImageData(0, 0, tmp.width, tmp.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!);
    d[i] = lum;
    d[i + 1] = lum;
    d[i + 2] = lum;
  }
  tctx.putImageData(imgData, 0, 0);
  ctx.drawImage(tmp, x, y, w, h);
  tmp.width = 0;
  tmp.height = 0;
}
