import type { BackgroundReplacementSpec, MaskBrushStroke } from '@printdesk/contracts';

export interface SegmentationConfidenceMask {
  width: number;
  height: number;
  /** Foreground probability in [0, 1] per pixel. */
  data: Float32Array;
}

export interface SegmentationQualitySummary {
  foregroundCoverage: number;
  edgeSoftnessRatio: number;
  usable: boolean;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : 'ffffff';
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function sampleBilinearConfidence(
  mask: SegmentationConfidenceMask,
  nx: number,
  ny: number,
): number {
  const gx = clamp01(nx) * Math.max(0, mask.width - 1);
  const gy = clamp01(ny) * Math.max(0, mask.height - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(mask.width - 1, x0 + 1);
  const y1 = Math.min(mask.height - 1, y0 + 1);
  const tx = gx - x0;
  const ty = gy - y0;

  const w = mask.width;
  const c00 = mask.data[y0 * w + x0] ?? 0;
  const c10 = mask.data[y0 * w + x1] ?? 0;
  const c01 = mask.data[y1 * w + x0] ?? 0;
  const c11 = mask.data[y1 * w + x1] ?? 0;
  const top = c00 + (c10 - c00) * tx;
  const bot = c01 + (c11 - c01) * tx;
  return top + (bot - top) * ty;
}

function distSqToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-8) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = clamp01(((px - ax) * dx + (py - ay) * dy) / lenSq);
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

function applyStrokeOverride(
  alpha: number,
  nx: number,
  ny: number,
  strokes: readonly MaskBrushStroke[],
): number {
  let out = alpha;
  for (const stroke of strokes) {
    const pts = stroke.points;
    if (pts.length === 0) continue;
    const r = stroke.radiusNorm;
    const rSq = r * r;
    let minDistSq = Infinity;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i]!;
      const b = i + 1 < pts.length ? pts[i + 1]! : a;
      const dSq = distSqToSegment(nx, ny, a.x, a.y, b.x, b.y);
      if (dSq < minDistSq) minDistSq = dSq;
    }
    if (minDistSq <= rSq) {
      const falloff = clamp01(1 - Math.sqrt(minDistSq) / r);
      const strength = clamp01(falloff * 1.6);
      out = stroke.mode === 'keep' ? Math.max(out, strength) : Math.min(out, 1 - strength);
    }
  }
  return out;
}

/** Summarizes portrait segmentation coverage and soft boundary transitions for quality evaluation. */
export function summarizeSegmentationMaskQuality(
  mask: SegmentationConfidenceMask,
  threshold = 0.5,
): SegmentationQualitySummary {
  const n = mask.data.length;
  if (n === 0) return { foregroundCoverage: 0, edgeSoftnessRatio: 0, usable: false };
  let fg = 0;
  let soft = 0;
  for (let i = 0; i < n; i += 1) {
    const v = mask.data[i] ?? 0;
    if (v >= threshold) fg += 1;
    if (v > 0.12 && v < 0.88) soft += 1;
  }
  const foregroundCoverage = Number((fg / n).toFixed(4));
  const edgeSoftnessRatio = Number((soft / n).toFixed(4));
  const usable = foregroundCoverage >= 0.04 && foregroundCoverage <= 0.96;
  return { foregroundCoverage, edgeSoftnessRatio, usable };
}

/**
 * Applies bilinearly upscaled confidence matte, edge feathering, manual brush strokes, and
 * transparent/solid color replacement cleanly across both preview and 300 DPI export buffers.
 */
export function applyBackgroundMatteToRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mask: SegmentationConfidenceMask,
  spec: BackgroundReplacementSpec,
): Uint8ClampedArray {
  if (spec.mode === 'original') return rgba;
  const out = new Uint8ClampedArray(rgba);
  const ramp = 0.08 + (spec.featherPx / 16) * 0.24;
  const low = clamp01(spec.threshold - ramp);
  const high = clamp01(spec.threshold + ramp);
  const span = Math.max(0.02, high - low);
  const solid = spec.mode === 'solid';
  const [bgR, bgG, bgB] = parseHexRgb(spec.fillColor);

  for (let y = 0; y < height; y += 1) {
    const ny = height > 1 ? y / (height - 1) : 0;
    for (let x = 0; x < width; x += 1) {
      const nx = width > 1 ? x / (width - 1) : 0;
      const conf = sampleBilinearConfidence(mask, nx, ny);
      let alpha = clamp01((conf - low) / span);
      // Smoothstep curve reduces quantized banding along hair and shoulder contours.
      alpha = alpha * alpha * (3 - 2 * alpha);
      if (spec.brushStrokes.length > 0) {
        alpha = applyStrokeOverride(alpha, nx, ny, spec.brushStrokes);
      }

      const idx = (y * width + x) * 4;
      const origA = (rgba[idx + 3] ?? 255) / 255;
      const effA = alpha * origA;
      const fr = rgba[idx] ?? 0;
      const fg = rgba[idx + 1] ?? 0;
      const fb = rgba[idx + 2] ?? 0;

      if (solid) {
        out[idx] = Math.round(fr * effA + bgR * (1 - effA));
        out[idx + 1] = Math.round(fg * effA + bgG * (1 - effA));
        out[idx + 2] = Math.round(fb * effA + bgB * (1 - effA));
        out[idx + 3] = 255;
      } else {
        out[idx] = fr;
        out[idx + 1] = fg;
        out[idx + 2] = fb;
        out[idx + 3] = Math.round(effA * 255);
      }
    }
  }
  return out;
}
