import { DEFAULT_IMAGE_ADJUSTMENTS, type ImageAdjustments } from '@printdesk/contracts';

function clampRange(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampByte(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value | 0;
}

export function clampImageAdjustments(input: Partial<ImageAdjustments>): ImageAdjustments {
  const merged = { ...DEFAULT_IMAGE_ADJUSTMENTS, ...input };
  return {
    brightness: clampRange(merged.brightness, -100, 100),
    contrast: clampRange(merged.contrast, -100, 100),
    exposure: clampRange(merged.exposure, -100, 100),
    saturation: clampRange(merged.saturation, -100, 100),
    temperature: clampRange(merged.temperature, -100, 100),
    tint: clampRange(merged.tint, -100, 100),
    highlights: clampRange(merged.highlights, -100, 100),
    shadows: clampRange(merged.shadows, -100, 100),
    sharpening: clampRange(merged.sharpening, 0, 100),
    noiseReduction: clampRange(merged.noiseReduction, 0, 100),
    autoEnhanced: Boolean(merged.autoEnhanced),
  };
}

/** Merges batch tone adjustments across selected items without overwriting untouched channels unless set. */
export function mergeBatchAdjustments(
  current: ImageAdjustments,
  patch: Partial<ImageAdjustments>,
): ImageAdjustments {
  return clampImageAdjustments({ ...current, ...patch });
}

/**
 * Estimates non-destructive Auto Enhance parameters from RGBA luminance percentiles (5%–95%).
 */
export function computeAutoEnhanceAdjustments(rgba: Uint8ClampedArray): ImageAdjustments {
  const hist = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    const lum = Math.round(
      0.299 * (rgba[i] ?? 0) + 0.587 * (rgba[i + 1] ?? 0) + 0.114 * (rgba[i + 2] ?? 0),
    );
    hist[clampByte(lum)] = (hist[clampByte(lum)] ?? 0) + 1;
    count += 1;
  }
  if (count === 0) return { ...DEFAULT_IMAGE_ADJUSTMENTS, autoEnhanced: true };

  let low = 0;
  let high = 255;
  let acc = 0;
  for (let b = 0; b < 256; b += 1) {
    acc += hist[b] ?? 0;
    if (acc >= count * 0.05) {
      low = b;
      break;
    }
  }
  acc = 0;
  for (let b = 255; b >= 0; b -= 1) {
    acc += hist[b] ?? 0;
    if (acc >= count * 0.05) {
      high = b;
      break;
    }
  }

  const span = Math.max(32, high - low);
  const contrastBoost = clampRange(Math.round(((210 - span) / 210) * 35), 0, 35);
  const mid = (low + high) / 2;
  const exposureBoost = clampRange(Math.round(((128 - mid) / 128) * 28), -20, 25);

  return clampImageAdjustments({
    exposure: exposureBoost,
    contrast: contrastBoost,
    shadows: low > 24 ? 12 : 0,
    highlights: high < 235 ? 8 : 0,
    saturation: 8,
    autoEnhanced: true,
  });
}

/**
 * Computes fast Laplacian variance over grayscale pixels as a local blur score (lower = blurrier).
 */
export function computeLaplacianBlurScore(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  if (width < 3 || height < 3) return 0;
  const luma = new Float32Array(width * height);
  for (let p = 0; p < luma.length; p += 1) {
    const idx = p * 4;
    luma[p] =
      0.299 * (rgba[idx] ?? 0) + 0.587 * (rgba[idx + 1] ?? 0) + 0.114 * (rgba[idx + 2] ?? 0);
  }
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const c = y * width + x;
      const lap =
        (luma[c - width] ?? 0) +
        (luma[c + width] ?? 0) +
        (luma[c - 1] ?? 0) +
        (luma[c + 1] ?? 0) -
        4 * (luma[c] ?? 0);
      sum += lap;
      sumSq += lap * lap;
      n += 1;
    }
  }
  if (n === 0) return 0;
  const mean = sum / n;
  return Number(Math.max(0, sumSq / n - mean * mean).toFixed(2));
}

/**
 * Applies pixel color/tone adjustments (plus optional 3x3 smoothing/sharpen) inside a target RGBA buffer.
 */
export function applyPixelAdjustmentsToRgba(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  adj: ImageAdjustments,
): void {
  const expMult = Math.pow(2, adj.exposure / 60);
  const brightOffset = (adj.brightness / 100) * 64;
  const cFactor = ((100 + adj.contrast) / 100) ** 1.3;
  const satFactor = (100 + adj.saturation) / 100;
  const tempShift = (adj.temperature / 100) * 28;
  const tintShift = (adj.tint / 100) * 22;

  for (let i = 0; i + 3 < src.length; i += 4) {
    let r = (src[i] ?? 0) * expMult + brightOffset + tempShift;
    let g = (src[i + 1] ?? 0) * expMult + brightOffset - tintShift;
    let b = (src[i + 2] ?? 0) * expMult + brightOffset - tempShift;

    r = (r - 128) * cFactor + 128;
    g = (g - 128) * cFactor + 128;
    b = (b - 128) * cFactor + 128;

    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (adj.shadows !== 0 && lum < 0.5) {
      const lift = (adj.shadows / 100) * 45 * (1 - lum * 2);
      r += lift;
      g += lift;
      b += lift;
    }
    if (adj.highlights !== 0 && lum > 0.5) {
      const pull = (adj.highlights / 100) * 45 * ((lum - 0.5) * 2);
      r += pull;
      g += pull;
      b += pull;
    }

    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    dst[i] = clampByte(gray + (r - gray) * satFactor);
    dst[i + 1] = clampByte(gray + (g - gray) * satFactor);
    dst[i + 2] = clampByte(gray + (b - gray) * satFactor);
    dst[i + 3] = src[i + 3] ?? 255;
  }

  if ((adj.sharpening > 0 || adj.noiseReduction > 0) && width >= 3 && height >= 3) {
    applySpatialFilter(dst, width, height, adj.sharpening, adj.noiseReduction);
  }
}

function applySpatialFilter(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  sharpening: number,
  noiseReduction: number,
): void {
  const copy = new Uint8ClampedArray(buf);
  const amount = sharpening > 0 ? (sharpening / 100) * 0.75 : -(noiseReduction / 100) * 0.6;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = (y * width + x) * 4;
      for (let ch = 0; ch < 3; ch += 1) {
        const avg =
          ((copy[idx - width * 4 + ch] ?? 0) +
            (copy[idx + width * 4 + ch] ?? 0) +
            (copy[idx - 4 + ch] ?? 0) +
            (copy[idx + 4 + ch] ?? 0)) /
          4;
        const orig = copy[idx + ch] ?? 0;
        buf[idx + ch] = clampByte(orig + amount * (orig - avg));
      }
    }
  }
}
