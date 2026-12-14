import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
} from '@printdesk/contracts';
import {
  computeWorkingImageDimensions,
  DEFAULT_SHEET_CANVAS_SPEC,
  fromMillimeters,
  generateCuttingGuideSegments,
  mmToPixelsAtDpi,
  reorderPlacementLayer,
  snapPlacementToGuides,
  toMillimeters,
} from '../index.js';

const A4_CANVAS = DEFAULT_SHEET_CANVAS_SPEC;

const PASSPORT_TEMPLATE: LayoutPlacement = {
  id: 'tpl_1',
  fileId: 'file_1',
  assetId: 'asset_1',
  pageIndex: 0,
  xMm: 5,
  yMm: 5,
  widthMm: 35,
  heightMm: 45,
  zIndex: 0,
  transform: DEFAULT_IMAGE_TRANSFORM,
  adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
};

describe('@printdesk/print-engine sheet layout and dimensions', () => {
  it('converts physical dimensions, disables cutting guides by default, and enforces 16 MP cap', () => {
    expect(A4_CANVAS.showCuttingGuides).toBe(false);
    expect(toMillimeters(2, 'in')).toBe(50.8);
    expect(fromMillimeters(35, 'cm')).toBe(3.5);
    expect(mmToPixelsAtDpi(25.4, 300)).toBe(300);

    const preview = computeWorkingImageDimensions(6000, 4000);
    expect(preview).toEqual({ width: 1280, height: 853, downscaled: true });

    const capped = computeWorkingImageDimensions(8000, 8000, { maxEdgePx: 8000 });
    expect(capped.width * capped.height).toBeLessThanOrEqual(16_000_000);
  });

  it('snaps margins, right/bottom edges, and centers accurately with rotated cutting guides', () => {
    const marginSnap = snapPlacementToGuides(
      { ...PASSPORT_TEMPLATE, id: 'moving', xMm: 6.2, yMm: 5.8 },
      [],
      A4_CANVAS,
    );
    expect(marginSnap.placement.xMm).toBe(5);
    expect(marginSnap.placement.yMm).toBe(5);

    const centerSnap = snapPlacementToGuides(
      { ...PASSPORT_TEMPLATE, id: 'center', xMm: 210 / 2 - 35 / 2 + 1.1, yMm: 50 },
      [],
      A4_CANVAS,
    );
    expect(centerSnap.placement.xMm).toBeCloseTo(210 / 2 - 35 / 2, 2);
    expect(centerSnap.guides).toContainEqual({ axis: 'x', positionMm: 105 });

    const rightEdgeSnap = snapPlacementToGuides(
      { ...PASSPORT_TEMPLATE, id: 'right', xMm: 210 - 5 - 35 - 1.0, yMm: 50 },
      [],
      A4_CANVAS,
    );
    expect(rightEdgeSnap.placement.xMm).toBe(170);
    expect(rightEdgeSnap.guides).toContainEqual({ axis: 'x', positionMm: 205 });

    const second = { ...PASSPORT_TEMPLATE, id: 'tpl_2', xMm: 43, yMm: 5, zIndex: 1 };
    const reordered = reorderPlacementLayer([PASSPORT_TEMPLATE, second], 'tpl_1', 'front');
    expect(reordered[1]?.id).toBe('tpl_1');

    const guides = generateCuttingGuideSegments(
      [
        PASSPORT_TEMPLATE,
        {
          ...second,
          transform: { ...DEFAULT_IMAGE_TRANSFORM, rotationDeg: 90 },
        },
      ],
      0,
    );
    expect(guides).toHaveLength(16);
    // Offset marks start outside corners instead of touching photo edges.
    expect(guides[0]!.x1Mm).toBeCloseTo(4.25, 2);
    expect(guides[0]!.x2Mm).toBeCloseTo(2.25, 2);
  });
});
