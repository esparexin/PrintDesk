import { describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_TRANSFORM } from '@printdesk/contracts';
import {
  applyCropToPlacementRect,
  applyNinePointCropDrag,
  computeInlineCropFullSourceRect,
  computePlacementImageGeometry,
  computePresetImageSizing,
  computeProportionalImageSize,
  createEditorHistory,
  NINE_POINT_HANDLES,
  normalizeLegacyPlacement,
  projectSheetDeltaToCropSpace,
  pushHistorySnapshot,
  replacePresentSnapshot,
  snapCropToAspectRatio,
  undoHistorySnapshot,
} from '../index.js';

describe('editor-core nine-point crop geometry and gesture history', () => {
  it('supports independent freeform drag on all eight edge/corner handles and center pan', () => {
    const base = { ...DEFAULT_IMAGE_TRANSFORM.crop };
    const inset = NINE_POINT_HANDLES.reduce((acc, h) => {
      if (h === 'center') return acc;
      const dx = h.includes('w') ? 0.05 : h.includes('e') ? -0.05 : 0;
      const dy = h.includes('n') ? 0.04 : h.includes('s') ? -0.04 : 0;
      return applyNinePointCropDrag(acc, h, dx, dy);
    }, base);

    expect(inset.x).toBeGreaterThan(0.1);
    expect(inset.y).toBeGreaterThan(0.08);
    expect(inset.x + inset.width).toBeLessThan(0.9);
    expect(inset.y + inset.height).toBeLessThan(0.92);

    const panned = applyNinePointCropDrag(inset, 'center', 0.05, -0.03);
    expect(panned.width).toBe(inset.width);
    expect(panned.height).toBe(inset.height);
    expect(panned.x).toBeCloseTo(inset.x + 0.05, 4);
    expect(panned.y).toBeCloseTo(inset.y - 0.03, 4);
  });

  it('preserves anchors at boundaries when aspect ratio is locked', () => {
    const locked = snapCropToAspectRatio(DEFAULT_IMAGE_TRANSFORM.crop, 35 / 45, 4 / 3);
    expect(locked.aspectLocked).toBe(true);

    // Grow se past right/bottom edge and verify nw anchor (locked.x, locked.y) holds exact ratio
    const hitBound = applyNinePointCropDrag(locked, 'se', 0.8, 0.8, 4 / 3);
    expect(hitBound.x).toBe(locked.x);
    expect(hitBound.y).toBe(locked.y);
    const renderedRatio = (hitBound.width * (4 / 3)) / hitBound.height;
    expect(renderedRatio).toBeCloseTo(35 / 45, 2);

    // Drag nw past top/left edge and verify se anchor holds
    const shifted = applyNinePointCropDrag(
      { ...locked, x: 0.25, y: 0.25, width: 0.3, height: 0.3 / (35 / 45 / (4 / 3)) },
      'nw',
      -0.6,
      -0.6,
      4 / 3,
    );
    expect(shifted.x).toBeGreaterThanOrEqual(0);
    expect(shifted.y).toBeGreaterThanOrEqual(0);
    expect((shifted.width * (4 / 3)) / shifted.height).toBeCloseTo(35 / 45, 2);
  });

  it('keeps one undo snapshot for a crop gesture', () => {
    let history = createEditorHistory({ count: 0 });
    history = pushHistorySnapshot(history, { count: 1 });
    history = replacePresentSnapshot(history, { count: 2 });
    history = replacePresentSnapshot(history, { count: 3 });
    expect(history.past).toEqual([{ count: 0 }]);
    expect(undoHistorySnapshot(history).present).toEqual({ count: 0 });
  });

  it('updates freeform placement bounds on crop without shrinking rotated geometry', () => {
    const updated = applyCropToPlacementRect(
      { xMm: 20, yMm: 20, widthMm: 80, heightMm: 60 },
      DEFAULT_IMAGE_TRANSFORM.crop,
      { ...DEFAULT_IMAGE_TRANSFORM.crop, x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
    );
    expect(updated).toEqual({ xMm: 40, yMm: 35, widthMm: 40, heightMm: 30 });

    const rotated = applyCropToPlacementRect(
      { xMm: 20, yMm: 20, widthMm: 80, heightMm: 40 },
      DEFAULT_IMAGE_TRANSFORM.crop,
      { ...DEFAULT_IMAGE_TRANSFORM.crop, x: 0.5, y: 0, width: 0.5, height: 1 },
      { rotationDeg: 90 },
    );
    expect(rotated).toEqual({ xMm: 40, yMm: 40, widthMm: 40, heightMm: 40 });

    const geom = computePlacementImageGeometry(
      { width: 200, height: 100 },
      { width: 80, height: 40 },
      'fit',
      { ...DEFAULT_IMAGE_TRANSFORM, rotationDeg: 90 },
    );
    expect(geom).toMatchObject({ width: 80, height: 40, rotationDeg: 90 });
  });

  it('round-trips inline rotated crop geometry, proportional resize, presets, and legacy normalization', () => {
    const placed = { xMm: 30, yMm: 40, widthMm: 60, heightMm: 30 };
    const crop = { ...DEFAULT_IMAGE_TRANSFORM.crop, x: 0.2, y: 0.1, width: 0.5, height: 0.5 };
    for (const opts of [
      { rotationDeg: 0, flipX: false, flipY: false },
      { rotationDeg: 90, flipX: false, flipY: false },
      { rotationDeg: -45, flipX: true, flipY: false },
      { rotationDeg: 180, flipX: false, flipY: true },
    ]) {
      const fullRect = computeInlineCropFullSourceRect(placed, crop, opts);
      const back = applyCropToPlacementRect(fullRect, DEFAULT_IMAGE_TRANSFORM.crop, crop, opts);
      expect(back.xMm).toBeCloseTo(placed.xMm, 1);
      expect(back.yMm).toBeCloseTo(placed.yMm, 1);
      expect(back.widthMm).toBeCloseTo(placed.widthMm, 1);
      expect(back.heightMm).toBeCloseTo(placed.heightMm, 1);
    }

    const projected = projectSheetDeltaToCropSpace(0, 20, 100, 50, { rotationDeg: 90 });
    expect(projected.deltaX).toBeCloseTo(0.2, 4);
    expect(projected.deltaY).toBeCloseTo(0, 4);

    const lockedMin = applyNinePointCropDrag(
      { ...DEFAULT_IMAGE_TRANSFORM.crop, aspectLocked: true, targetAspectRatio: 4 },
      'se',
      -0.99,
      -0.99,
      1,
    );
    expect(lockedMin.width).toBeGreaterThanOrEqual(0.02);
    expect(lockedMin.height).toBeGreaterThanOrEqual(0.02);

    const resized = computeProportionalImageSize(
      { xMm: 20, yMm: 20, widthMm: 80, heightMm: 40 },
      'heightMm',
      60,
      2,
    );
    expect(resized.widthMm).toBe(120);
    expect(resized.heightMm).toBe(60);

    const run2kPreset = (
      crop: typeof DEFAULT_IMAGE_TRANSFORM.crop,
      presetId: string,
      presetWidthMm: number,
      presetHeightMm: number,
      strategy?: 'fit_proportional' | 'crop_to_preset',
    ) =>
      computePresetImageSizing({
        currentRect: { xMm: 10, yMm: 10, widthMm: 100, heightMm: 50 },
        naturalWidth: 2000,
        naturalHeight: 1000,
        crop,
        presetId,
        presetWidthMm,
        presetHeightMm,
        ...(strategy ? { strategy } : {}),
      });

    const propPreset = run2kPreset(
      DEFAULT_IMAGE_TRANSFORM.crop,
      'passport_35x45',
      35,
      45,
      'fit_proportional',
    );
    expect(propPreset.aspectMatches).toBe(false);
    expect(propPreset.rect.widthMm).toBe(35);
    expect(propPreset.rect.heightMm).toBe(17.5);
    expect(propPreset.crop.width).toBe(1);

    const visaPreset = run2kPreset(DEFAULT_IMAGE_TRANSFORM.crop, 'passport_2x2', 50.8, 50.8);
    expect(visaPreset.rect.widthMm).toBe(50.8);
    expect(visaPreset.rect.heightMm).toBe(50.8);
    expect(visaPreset.crop).toMatchObject({
      presetId: 'passport_2x2',
      aspectLocked: true,
      targetAspectRatio: 1,
      x: 0.25,
      y: 0,
      width: 0.5,
      height: 1,
    });

    const switchedPreset = computePresetImageSizing({
      currentRect: visaPreset.rect,
      naturalWidth: 2000,
      naturalHeight: 1000,
      crop: visaPreset.crop,
      presetId: 'passport_35x45',
      presetWidthMm: 35,
      presetHeightMm: 45,
    });
    expect(switchedPreset.rect.widthMm).toBe(35);
    expect(switchedPreset.rect.heightMm).toBe(45);
    expect(switchedPreset.crop.height).toBe(1);
    expect(switchedPreset.crop.width).toBeCloseTo(35 / 45 / 2, 4);

    const legacyFit = normalizeLegacyPlacement(
      {
        xMm: 10,
        yMm: 10,
        widthMm: 100,
        heightMm: 200,
        imageFit: 'fit' as const,
        resizeAspectLocked: false,
        transform: DEFAULT_IMAGE_TRANSFORM,
      },
      2000,
      1000,
    );
    expect(legacyFit).toMatchObject({ xMm: 10, yMm: 85, widthMm: 100, heightMm: 50 });
  });
});
