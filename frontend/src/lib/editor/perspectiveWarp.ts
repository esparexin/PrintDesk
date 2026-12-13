import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type ImageAdjustments,
  type LayoutPlacement,
  type NormalizedCropRect,
  type PerspectiveQuad,
} from '@printdesk/contracts';
import type { CuttingGuideSegment } from '@printdesk/print-engine';

export function hasToneChanges(adj: ImageAdjustments): boolean {
  return Object.keys(DEFAULT_IMAGE_ADJUSTMENTS).some((k) => {
    const key = k as keyof ImageAdjustments;
    return key !== 'autoEnhanced' && adj[key] !== DEFAULT_IMAGE_ADJUSTMENTS[key];
  });
}

export function resolveRenderTransform(
  t: LayoutPlacement['transform'],
  beforeMode: boolean,
  fullPreview: boolean,
) {
  if (beforeMode) {
    return {
      ...DEFAULT_IMAGE_TRANSFORM,
      crop: { ...DEFAULT_IMAGE_TRANSFORM.crop, aspectLocked: false },
    };
  }
  return fullPreview
    ? { ...t, crop: { ...DEFAULT_IMAGE_TRANSFORM.crop, aspectLocked: t.crop.aspectLocked } }
    : t;
}

function drawPerspectiveTriangle(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  s: [number, number, number, number, number, number],
  d: [number, number, number, number, number, number],
): void {
  const denom = (s[0] - s[4]) * (s[3] - s[5]) - (s[2] - s[4]) * (s[1] - s[5]);
  if (Math.abs(denom) < 1e-6) return;
  const m11 = ((d[0] - d[4]) * (s[3] - s[5]) - (d[2] - d[4]) * (s[1] - s[5])) / denom;
  const m12 = ((d[1] - d[5]) * (s[3] - s[5]) - (d[3] - d[5]) * (s[1] - s[5])) / denom;
  const m21 = ((d[2] - d[4]) * (s[0] - s[4]) - (d[0] - d[4]) * (s[2] - s[4])) / denom;
  const m22 = ((d[3] - d[5]) * (s[0] - s[4]) - (d[1] - d[5]) * (s[2] - s[4])) / denom;
  const dx = d[4] - m11 * s[4] - m21 * s[5];
  const dy = d[5] - m12 * s[4] - m22 * s[5];

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(d[0], d[1]);
  ctx.lineTo(d[2], d[3]);
  ctx.lineTo(d[4], d[5]);
  ctx.closePath();
  ctx.clip();
  ctx.transform(m11, m12, m21, m22, dx, dy);
  ctx.drawImage(src, 0, 0);
  ctx.restore();
}

/** Applies bilinear 4-corner quad warp over a subdivided 6x6 mesh preserving crisp edges. */
export function drawPerspectiveWarpedCanvas(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  quad: PerspectiveQuad,
  outW: number,
  outH: number,
): void {
  const steps = 6;
  const bilerp = (u: number, v: number) => ({
    x:
      ((1 - u) * (1 - v) * quad.tl.x +
        u * (1 - v) * quad.tr.x +
        u * v * quad.br.x +
        (1 - u) * v * quad.bl.x) *
      outW,
    y:
      ((1 - u) * (1 - v) * quad.tl.y +
        u * (1 - v) * quad.tr.y +
        u * v * quad.br.y +
        (1 - u) * v * quad.bl.y) *
      outH,
  });

  for (let row = 0; row < steps; row += 1) {
    const v0 = row / steps;
    const v1 = (row + 1) / steps;
    for (let col = 0; col < steps; col += 1) {
      const u0 = col / steps;
      const u1 = (col + 1) / steps;
      const sx0 = u0 * src.width;
      const sx1 = u1 * src.width;
      const sy0 = v0 * src.height;
      const sy1 = v1 * src.height;
      const p00 = bilerp(u0, v0);
      const p10 = bilerp(u1, v0);
      const p11 = bilerp(u1, v1);
      const p01 = bilerp(u0, v1);
      drawPerspectiveTriangle(
        ctx,
        src,
        [sx0, sy0, sx1, sy0, sx1, sy1],
        [p00.x, p00.y, p10.x, p10.y, p11.x, p11.y],
      );
      drawPerspectiveTriangle(
        ctx,
        src,
        [sx0, sy0, sx1, sy1, sx0, sy1],
        [p00.x, p00.y, p11.x, p11.y, p01.x, p01.y],
      );
    }
  }
}

export function drawCropScrim(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  crop: NormalizedCropRect,
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.rect(x + crop.x * w, y + crop.y * h, crop.width * w, crop.height * h);
  ctx.fill('evenodd');
  ctx.restore();
}

export function drawSheetCuttingGuides(
  ctx: CanvasRenderingContext2D,
  segments: readonly CuttingGuideSegment[],
  pxPerMm: number,
): void {
  ctx.save();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = Math.max(1, pxPerMm * 0.25);
  ctx.beginPath();
  for (const seg of segments) {
    ctx.moveTo(seg.x1Mm * pxPerMm, seg.y1Mm * pxPerMm);
    ctx.lineTo(seg.x2Mm * pxPerMm, seg.y2Mm * pxPerMm);
  }
  ctx.stroke();
  ctx.restore();
}
