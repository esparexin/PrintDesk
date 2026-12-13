import { describe, expect, it } from 'vitest';
import { DEFAULT_BACKGROUND_SPEC } from '@printdesk/contracts';
import {
  applyBackgroundMatteToRgba,
  computeMinimumRotationCoverZoom,
  computePassportFaceAlignment,
  summarizeSegmentationMaskQuality,
  type SegmentationConfidenceMask,
} from '../index.js';

describe('PR 09.3 pure passport alignment & background matting', () => {
  it('computes passport crop ratio, headroom, eye leveling, and multi-face advisories', () => {
    const result = computePassportFaceAlignment({
      faces: [
        { x: 0.1, y: 0.2, width: 0.08, height: 0.1, score: 0.9 },
        {
          x: 0.35,
          y: 0.22,
          width: 0.28,
          height: 0.32,
          score: 0.94,
          // Reversed anatomical order (rightEye < leftEye in normalized X, as emitted by MediaPipe)
          leftEye: { x: 0.55, y: 0.345 },
          rightEye: { x: 0.43, y: 0.33 },
        },
      ],
      imageWidth: 800,
      imageHeight: 1000,
      targetWidthMm: 35,
      targetHeightMm: 45,
      presetId: 'passport_35x45',
    });

    expect(result).not.toBeNull();
    expect(result!.crop.aspectLocked).toBe(true);
    expect(result!.crop.presetId).toBe('passport_35x45');
    const actualNormRatio = result!.crop.width / result!.crop.height;
    expect(actualNormRatio * (800 / 1000)).toBeCloseTo(35 / 45, 2);
    expect(Math.abs(result!.rotationDeg)).toBeLessThanOrEqual(10);
    expect(result!.advisory).toContain('2 faces found');
  });

  it('applies bilinear background matte, feathering, brush corrections, and quality summary', () => {
    const mask: SegmentationConfidenceMask = {
      width: 4,
      height: 4,
      data: new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0]),
    };
    const quality = summarizeSegmentationMaskQuality(mask);
    expect(quality.usable).toBe(true);
    expect(quality.foregroundCoverage).toBe(0.25);

    const rgba = new Uint8ClampedArray(16 * 4);
    for (let i = 0; i < 16; i += 1) {
      rgba[i * 4] = 200;
      rgba[i * 4 + 1] = 150;
      rgba[i * 4 + 2] = 120;
      rgba[i * 4 + 3] = 255;
    }

    const solidOut = applyBackgroundMatteToRgba(rgba, 4, 4, mask, {
      ...DEFAULT_BACKGROUND_SPEC,
      mode: 'solid',
      fillColor: '#ffffff',
      brushStrokes: [{ mode: 'keep', radiusNorm: 0.12, points: [{ x: 0, y: 0 }] }],
    });
    // Corner (0,0) kept by manual brush stroke
    expect(solidOut[0]).toBe(200);
    // Corner (3,0) background replaced with white (#ffffff)
    expect(solidOut[3 * 4]).toBe(255);
    expect(solidOut[3 * 4 + 1]).toBe(255);
    expect(solidOut[3 * 4 + 2]).toBe(255);
  });

  it('rejects invalid inputs and guarantees full corner cover zoom under rotated passport crops', () => {
    expect(() =>
      computePassportFaceAlignment({
        faces: [],
        imageWidth: 0,
        imageHeight: 1000,
        targetWidthMm: 35,
        targetHeightMm: 45,
        presetId: 'passport_35x45',
      }),
    ).toThrow(/imageWidth/);
    expect(() =>
      computePassportFaceAlignment({
        faces: [],
        imageWidth: 800,
        imageHeight: 1000,
        targetWidthMm: Number.NaN,
        targetHeightMm: 45,
        presetId: 'passport_35x45',
      }),
    ).toThrow(/targetWidthMm/);
    expect(() =>
      computePassportFaceAlignment({
        faces: [],
        imageWidth: 800,
        imageHeight: 1000,
        targetWidthMm: 35,
        targetHeightMm: 45,
        presetId: '  ',
      }),
    ).toThrow(/presetId/);

    const narrowZoom = computeMinimumRotationCoverZoom(15, 20, 40);
    const rad = (15 * Math.PI) / 180;
    expect(narrowZoom).toBeGreaterThanOrEqual(Math.cos(rad) + 2 * Math.sin(rad));

    const tilted = computePassportFaceAlignment({
      faces: [
        {
          x: 0.3,
          y: 0.25,
          width: 0.3,
          height: 0.35,
          score: 0.95,
          leftEye: { x: 0.52, y: 0.41 },
          rightEye: { x: 0.4, y: 0.38 },
        },
      ],
      imageWidth: 1000,
      imageHeight: 1200,
      targetWidthMm: 25,
      targetHeightMm: 35,
      presetId: 'passport_25x35',
    });
    expect(tilted).not.toBeNull();
    const minNeeded =
      Math.cos((Math.abs(tilted!.rotationDeg) * Math.PI) / 180) +
      (35 / 25) * Math.sin((Math.abs(tilted!.rotationDeg) * Math.PI) / 180);
    expect(tilted!.recommendedZoom).toBeGreaterThanOrEqual(minNeeded);
  });
});
