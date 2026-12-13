import { describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_TRANSFORM } from '@printdesk/contracts';
import {
  applyNinePointCropDrag,
  computeCropFullSheetRect,
  computePlacementBoxFromCrop,
  createEditorHistory,
  NINE_POINT_HANDLES,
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

  it('projects crop sheet fullRect and placement box losslessly and supports gesture snapshots', () => {
    const crop = { ...DEFAULT_IMAGE_TRANSFORM.crop, x: 0.2, y: 0.1, width: 0.5, height: 0.6 };
    const box = { xMm: 20, yMm: 30, widthMm: 50, heightMm: 60 };
    const full = computeCropFullSheetRect(box, crop);
    expect(full.widthMm).toBeCloseTo(100, 2);
    expect(full.heightMm).toBeCloseTo(100, 2);
    expect(computePlacementBoxFromCrop(full, crop)).toEqual(box);

    let history = createEditorHistory({ count: 0 });
    history = pushHistorySnapshot(history, { count: 1 });
    history = replacePresentSnapshot(history, { count: 2 });
    history = replacePresentSnapshot(history, { count: 3 });
    expect(history.past).toEqual([{ count: 0 }]);
    expect(undoHistorySnapshot(history).present).toEqual({ count: 0 });
  });
});
