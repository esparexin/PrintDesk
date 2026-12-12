import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import {
  autoArrangeItemsOnSheet,
  computeWorkingImageDimensions,
  fromMillimeters,
  generateCuttingGuideSegments,
  mmToPixelsAtDpi,
  reorderPlacementLayer,
  snapPlacementToGuides,
  toMillimeters,
} from '../index.js';

const A4_CANVAS: SheetCanvasSpec = {
  presetId: 'sheet_a4',
  widthMm: 210,
  heightMm: 297,
  unit: 'mm',
  showCuttingGuides: true,
  snapEnabled: true,
  spacingMm: 3,
  marginMm: 5,
  pageCount: 1,
};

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
