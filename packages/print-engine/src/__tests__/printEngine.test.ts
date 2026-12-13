import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
} from '@printdesk/contracts';
import {
  autoArrangeItemsOnSheet,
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
  xMm: 0,
  yMm: 0,
  widthMm: 35,
  heightMm: 45,
  zIndex: 0,
  transform: DEFAULT_IMAGE_TRANSFORM,
  adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
};

describe('@printdesk/print-engine sheet layout and dimensions', () => {
  it('converts physical dimensions and enforces 16 MP working pixel budget', () => {
    expect(toMillimeters(2, 'in')).toBe(50.8);
    expect(fromMillimeters(35, 'cm')).toBe(3.5);
    expect(mmToPixelsAtDpi(25.4, 300)).toBe(300);

    const preview = computeWorkingImageDimensions(6000, 4000);
    expect(preview).toEqual({ width: 1280, height: 853, downscaled: true });

    const capped = computeWorkingImageDimensions(8000, 8000, { maxEdgePx: 8000 });
    expect(capped.width * capped.height).toBeLessThanOrEqual(16_000_000);
  });

  it('auto-arranges copies across multiple pages, snaps, reorders, and creates cutting guides', () => {
    let seq = 0;
    const filled = autoArrangeItemsOnSheet(
      [PASSPORT_TEMPLATE],
      A4_CANVAS,
      { kind: 'count', copiesPerTemplate: 35 },
      () => `item_${++seq}`,
    );
    expect(filled.pageCount).toBe(2);
    expect(filled.items).toHaveLength(35);
    expect(filled.items[34]?.pageIndex).toBe(1);

    const snapped = snapPlacementToGuides(
      { ...PASSPORT_TEMPLATE, id: 'moving', xMm: 6.2, yMm: 5.8 },
      [filled.items[0]!],
      A4_CANVAS,
    );
    expect(snapped.placement.xMm).toBe(5);
    expect(snapped.guides.length).toBeGreaterThan(0);

    const reordered = reorderPlacementLayer(filled.items.slice(0, 2), filled.items[0]!.id, 'front');
    expect(reordered[1]?.id).toBe(filled.items[0]!.id);
    expect(generateCuttingGuideSegments(filled.items, 0)).toHaveLength(30 * 8);
  });
});

describe('arrangement with occupied pages', () => {
  it('keeps unselected photos and existing pages while placing mixed physical sizes without overlap', () => {
    const first = { ...PASSPORT_TEMPLATE, id: 'tall', widthMm: 45, heightMm: 80 };
    const second = { ...PASSPORT_TEMPLATE, id: 'wide', widthMm: 80, heightMm: 35, xMm: 60 };
    const fixed = { ...PASSPORT_TEMPLATE, id: 'fixed', xMm: 100, yMm: 125 };
    const other = { ...PASSPORT_TEMPLATE, id: 'existing-page', pageIndex: 1 };
    let ids = 0;
    const result = autoArrangeItemsOnSheet(
      [first, second, fixed, other],
      { ...A4_CANVAS, pageCount: 3 },
      { kind: 'count', copiesPerTemplate: 8 },
      () => `copy-${++ids}`,
      0,
      [first.id, second.id],
    );
    expect(result.pageCount).toBeGreaterThanOrEqual(3);
    expect(result.items).toHaveLength(18);
    expect(result.items.find((item) => item.id === fixed.id)).toEqual(fixed);
    expect(result.items.filter((item) => item.pageIndex === 1)).toEqual([other]);
    expect(result.items.filter((item) => item.widthMm === 45 && item.heightMm === 80)).toHaveLength(
      8,
    );
    expect(result.items.filter((item) => item.widthMm === 80 && item.heightMm === 35)).toHaveLength(
      8,
    );
    for (const [index, photo] of result.items.entries()) {
      for (const later of result.items
        .slice(index + 1)
        .filter((item) => item.pageIndex === photo.pageIndex)) {
        expect(
          photo.xMm + photo.widthMm <= later.xMm ||
            later.xMm + later.widthMm <= photo.xMm ||
            photo.yMm + photo.heightMm <= later.yMm ||
            later.yMm + later.heightMm <= photo.yMm,
        ).toBe(true);
      }
    }
  });

  it('fills only the active page, leaving a saturated layout intact', () => {
    const photo = {
      ...PASSPORT_TEMPLATE,
      pageIndex: 1,
      xMm: 5,
      yMm: 5,
      widthMm: 200,
      heightMm: 287,
    };
    const fixed = { ...PASSPORT_TEMPLATE, id: 'first-page' };
    const result = autoArrangeItemsOnSheet(
      [fixed, photo],
      { ...A4_CANVAS, pageCount: 2 },
      { kind: 'fill_page' },
      () => 'unexpected',
      1,
    );
    expect(result.items).toEqual([fixed, photo]);
    expect(result.pageCount).toBe(2);
  });
});
