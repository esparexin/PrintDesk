import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
} from '@printdesk/contracts';
import {
  applyNinePointCropDrag,
  applyPixelAdjustmentsToRgba,
  clonePlacementsWithNewIds,
  computeAutoEnhanceAdjustments,
  computeLaplacianBlurScore,
  computeImageFitSize,
  createEditorHistory,
  mergeBatchAdjustments,
  NINE_POINT_HANDLES,
  pushHistorySnapshot,
  redoHistorySnapshot,
  toggleSelectedPlacementIds,
  undoHistorySnapshot,
} from '../index.js';

describe('@printdesk/editor-core pure editing engine', () => {
  it('supports nine-point freeform crop handles, center translation, and optional lock', () => {
    expect(NINE_POINT_HANDLES).toHaveLength(9);
    const free = applyNinePointCropDrag(DEFAULT_IMAGE_TRANSFORM.crop, 'nw', 0.1, 0.2);
    expect(free).toMatchObject({ x: 0.1, y: 0.2, width: 0.9, height: 0.8 });

    const narrowed = applyNinePointCropDrag(free, 'e', -0.1, 0);
    const moved = applyNinePointCropDrag(narrowed, 'center', 0.05, -0.1);
    expect(moved).toMatchObject({ x: 0.15, y: 0.1, width: 0.8, height: 0.8 });

    const locked = applyNinePointCropDrag(
      { ...DEFAULT_IMAGE_TRANSFORM.crop, aspectLocked: true, targetAspectRatio: 1 },
      'se',
      -0.2,
      -0.5,
      1,
    );
    expect(locked.width).toBeCloseTo(locked.height, 4);

    const fit = computeImageFitSize(
      { width: 2000 * free.width, height: 1000 * free.height },
      { width: 35, height: 45 },
      'fit',
    );
    expect(fit.width / fit.height).toBeCloseTo((2000 * 0.9) / (1000 * 0.8), 2);
  });

  it('fits or covers the print frame proportionally even when the source is rotated', () => {
    const image = { width: 200, height: 100 };
    const frame = { width: 100, height: 200 };
    expect(computeImageFitSize(image, frame, 'fit')).toEqual({ width: 100, height: 50 });
    expect(computeImageFitSize(image, frame, 'fill')).toEqual({ width: 400, height: 200 });
    for (const mode of ['fit', 'fill'] as const) {
      const rotated = computeImageFitSize(image, frame, mode, 90);
      expect(rotated.width).toBeCloseTo(200);
      expect(rotated.height).toBeCloseTo(100);
    }
  });

  it('computes auto enhance, blur score, pixel adjustments, and bounded undo/redo history', () => {
    const rgba = new Uint8ClampedArray([
      40, 40, 40, 255, 80, 80, 80, 255, 60, 60, 60, 255, 100, 100, 100, 255, 120, 120, 120, 255, 90,
      90, 90, 255, 70, 70, 70, 255, 110, 110, 110, 255, 50, 50, 50, 255,
    ]);
    const auto = computeAutoEnhanceAdjustments(rgba);
    expect(auto.autoEnhanced).toBe(true);
    expect(auto.contrast).toBeGreaterThan(0);

    const out = new Uint8ClampedArray(rgba.length);
    const merged = mergeBatchAdjustments(DEFAULT_IMAGE_ADJUSTMENTS, {
      brightness: 20,
      sharpness: 0,
    } as never);
    applyPixelAdjustmentsToRgba(rgba, out, 3, 3, { ...merged, sharpening: 25 });
    expect(out[0]).toBeGreaterThan(rgba[0]!);
    expect(computeLaplacianBlurScore(rgba, 3, 3)).toBeGreaterThanOrEqual(0);

    let history = createEditorHistory<number>(0, 2);
    history = pushHistorySnapshot(history, 1);
    history = pushHistorySnapshot(history, 2);
    history = pushHistorySnapshot(history, 3);
    expect(history.past).toEqual([1, 2]);
    history = undoHistorySnapshot(history);
    expect(history.present).toBe(2);
    history = redoHistorySnapshot(history);
    expect(history.present).toBe(3);
  });

  it('toggles multi-selection and duplicates placements preserving asset references', () => {
    expect(toggleSelectedPlacementIds(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(toggleSelectedPlacementIds(['a', 'b'], 'a', true)).toEqual(['b']);
    const src: LayoutPlacement = {
      id: 'p1',
      fileId: 'f1',
      assetId: 'a1',
      pageIndex: 0,
      xMm: 10,
      yMm: 10,
      widthMm: 35,
      heightMm: 45,
      zIndex: 0,
      transform: DEFAULT_IMAGE_TRANSFORM,
      adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
    };
    const [clone] = clonePlacementsWithNewIds([src], () => 'p2', { startZIndex: 1 });
    expect(clone?.id).toBe('p2');
    expect(clone?.assetId).toBe('a1');
    expect(clone?.xMm).toBe(14);
  });
});

it('applies noise reduction before sharpening when both are enabled', () => {
  const source = new Uint8ClampedArray(7 * 7 * 4);
  for (let i = 0; i < source.length; i += 4) {
    const value = i % 12 === 0 ? 120 : 70;
    source.set([value, value, value, 255], i);
  }
  const both = new Uint8ClampedArray(source.length);
  const reduced = new Uint8ClampedArray(source.length);
  const sharpened = new Uint8ClampedArray(source.length);
  applyPixelAdjustmentsToRgba(source, reduced, 7, 7, {
    ...DEFAULT_IMAGE_ADJUSTMENTS,
    noiseReduction: 70,
  });
  applyPixelAdjustmentsToRgba(source, sharpened, 7, 7, {
    ...DEFAULT_IMAGE_ADJUSTMENTS,
    sharpening: 85,
  });
  applyPixelAdjustmentsToRgba(source, both, 7, 7, {
    ...DEFAULT_IMAGE_ADJUSTMENTS,
    noiseReduction: 70,
    sharpening: 85,
  });
  expect(both).not.toEqual(sharpened);
  expect(both).not.toEqual(reduced);
});
