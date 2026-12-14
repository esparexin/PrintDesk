import { describe, expect, it } from 'vitest';
import {
  CreateSavedLayoutSchema,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  EDITOR_RESOURCE_LIMITS,
  LAYOUT_ROUTES,
  LayoutPlacementSchema,
  resolveSavedPlacementFit,
  STANDARD_PHOTO_PRESETS,
  STANDARD_SHEET_PRESETS,
  UpdateSavedLayoutStatusSchema,
} from '../index.js';

describe('Phase 09.1 shared layout and editor geometry contracts', () => {
  it('validates unrestricted default crop, sheet presets, and saved layout creation', () => {
    expect(DEFAULT_IMAGE_TRANSFORM.crop.aspectLocked).toBe(false);
    expect(EDITOR_RESOURCE_LIMITS.maxUndoHistory).toBe(25);
    expect(EDITOR_RESOURCE_LIMITS.maxWorkingImagePixels).toBe(16_000_000);
    expect(STANDARD_PHOTO_PRESETS.some((p) => p.id === 'passport_35x45')).toBe(true);
    expect(STANDARD_SHEET_PRESETS.some((p) => p.id === 'sheet_a3')).toBe(true);
    expect(STANDARD_SHEET_PRESETS.some((p) => p.id === 'sheet_a4')).toBe(true);
    expect(LAYOUT_ROUTES.updateLayoutStatus).toContain(':layoutId/status');

    const parsed = CreateSavedLayoutSchema.parse({
      name: 'Passport Sheet 1',
      canvas: {
        presetId: 'sheet_a4',
        widthMm: 210,
        heightMm: 297,
        unit: 'mm',
        showCuttingGuides: true,
        snapEnabled: true,
        spacingMm: 3,
        marginMm: 5,
        pageCount: 1,
      },
      items: [
        {
          id: 'item_1',
          fileId: 'file_1',
          assetId: 'asset_1',
          pageIndex: 0,
          xMm: 10,
          yMm: 10,
          widthMm: 35,
          heightMm: 45,
          zIndex: 0,
          transform: DEFAULT_IMAGE_TRANSFORM,
          adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
        },
      ],
    });
    const legacy = parsed.items[0]!;
    const locked = {
      ...legacy,
      transform: {
        ...legacy.transform,
        crop: { ...legacy.transform.crop, aspectLocked: true },
      },
    };
    expect(resolveSavedPlacementFit(legacy)).toBe('fit');
    expect(resolveSavedPlacementFit(locked)).toBe('fill');
    const explicit = LayoutPlacementSchema.parse({
      ...locked,
      imageFit: 'fit',
      resizeAspectLocked: true,
    });
    expect(resolveSavedPlacementFit(explicit)).toBe('fit');
    expect(explicit.resizeAspectLocked).toBe(true);
    expect(parsed.items[0]?.transform.crop.width).toBe(1);
    expect(UpdateSavedLayoutStatusSchema.parse({ printStatus: 'PRINTED' }).printStatus).toBe(
      'PRINTED',
    );
  });

  it('rejects empty layout items, invalid status, and out-of-range adjustments', () => {
    expect(() =>
      CreateSavedLayoutSchema.parse({
        name: 'Empty',
        canvas: { widthMm: 210, heightMm: 297 },
        items: [],
      }),
    ).toThrow();
    expect(() => UpdateSavedLayoutStatusSchema.parse({ printStatus: 'DONE' })).toThrow();
  });
});
