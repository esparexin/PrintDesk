import { describe, expect, it } from 'vitest';
import { dragPhotoFrame, sizePhotoFrame, type PhotoResizeHandle } from '../index.js';

const sheet = { widthMm: 210, heightMm: 297 };
const frame = { xMm: 20, yMm: 30, widthMm: 88, heightMm: 44 };

describe('physical photo frames', () => {
  const cases: [PhotoResizeHandle, number, number, number, number][] = [
    ['nw', 30, 35, 78, 39],
    ['n', 20, 35, 88, 39],
    ['ne', 20, 35, 98, 39],
    ['e', 20, 30, 98, 44],
    ['se', 20, 30, 98, 49],
    ['s', 20, 30, 88, 49],
    ['sw', 30, 30, 78, 49],
    ['w', 30, 30, 78, 44],
  ];
  it.each(cases)(
    'resizes the %s handle with the opposite edge fixed',
    (handle, xMm, yMm, widthMm, heightMm) => {
      expect(dragPhotoFrame(frame, handle, 10, 5, sheet, false)).toEqual({
        xMm,
        yMm,
        widthMm,
        heightMm,
      });
    },
  );

  it('sizes by the entered dimension, preserves proportion and clamps at sheet limits', () => {
    const byWidth = sizePhotoFrame(frame, 'widthMm', 120, sheet, true);
    expect(byWidth.widthMm).toBeCloseTo(120);
    expect(byWidth.heightMm).toBeCloseTo(60);
    const byHeight = sizePhotoFrame(frame, 'heightMm', 200, sheet, true);
    expect(byHeight.widthMm).toBeCloseTo(210);
    expect(byHeight.heightMm).toBeCloseTo(105);
    expect(sizePhotoFrame(frame, 'heightMm', 200, sheet, false)).toEqual({
      widthMm: 88,
      heightMm: 200,
    });
    const resized = dragPhotoFrame(frame, 'se', 72, 36, sheet, true);
    expect(resized.xMm).toBe(20);
    expect(resized.yMm).toBe(30);
    expect(resized.widthMm).toBeCloseTo(160);
    expect(resized.heightMm).toBeCloseTo(80);
    const bounded = dragPhotoFrame(resized, 'w', -100, 0, sheet, true);
    expect(bounded.xMm).toBeCloseTo(0);
    expect(bounded.yMm).toBeCloseTo(25);
    expect(bounded.widthMm).toBeCloseTo(180);
    expect(bounded.heightMm).toBeCloseTo(90);
    const shrink = dragPhotoFrame(frame, 'se', -500, -500, sheet, true);
    expect(shrink.widthMm).toBe(10);
    expect(shrink.heightMm).toBe(5);
  });
});
