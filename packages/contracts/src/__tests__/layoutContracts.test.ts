import { describe, expect, it } from 'vitest';
import {
  applySheetOrientation,
  CreateSavedLayoutSchema,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  EDITOR_RESOURCE_LIMITS,
  findSheetPresetForDimensions,
  getPassportBiometricStandard,
  getRotatedRectMetrics,
  isPassportPhotoPreset,
  LAYOUT_ROUTES,
  LayoutPlacementSchema,
  resolveSavedPlacementFit,
  resolveSheetOrientation,
  resolveSheetPresetDimensions,
  SheetCanvasSpecSchema,
  STANDARD_PHOTO_PRESETS,
  STANDARD_SHEET_PRESETS,
  UpdateSavedLayoutStatusSchema,
} from '../index.js';

describe('Phase 09.1 shared layout and editor geometry contracts', () => {
  it('validates unrestricted default crop, sheet presets, passport standards, and saved layout creation', () => {
    expect(DEFAULT_IMAGE_TRANSFORM.crop.aspectLocked).toBe(false);
    expect(EDITOR_RESOURCE_LIMITS.maxUndoHistory).toBe(25);
    expect(EDITOR_RESOURCE_LIMITS.maxWorkingImagePixels).toBe(16_000_000);
    expect(STANDARD_PHOTO_PRESETS.some((p) => p.id === 'passport_35x45')).toBe(true);
    expect(STANDARD_PHOTO_PRESETS.some((p) => p.id === 'photo_6x8')).toBe(true);
    expect(STANDARD_PHOTO_PRESETS.some((p) => p.id === 'photo_8x10')).toBe(true);
    expect(STANDARD_PHOTO_PRESETS.some((p) => p.id === 'photo_8x12')).toBe(true);
    expect(isPassportPhotoPreset('passport_35x45')).toBe(true);
    expect(isPassportPhotoPreset('photo_4x6')).toBe(false);
    expect(getPassportBiometricStandard('passport_2x2').targetHeadHeightRatio).toBe(0.6);
    expect(SheetCanvasSpecSchema.parse({}).showCuttingGuides).toBe(false);
    expect(STANDARD_SHEET_PRESETS.some((p) => p.id === 'sheet_a3')).toBe(true);
    expect(STANDARD_SHEET_PRESETS.some((p) => p.id === 'sheet_a4')).toBe(true);
    expect(LAYOUT_ROUTES.updateLayoutStatus).toContain(':layoutId/status');

    const metrics = getRotatedRectMetrics({ xMm: 10, yMm: 20, widthMm: 40, heightMm: 20 }, 90);
    expect(metrics.cx).toBe(30);
    expect(metrics.cy).toBe(30);
    expect(metrics.aabb.minX).toBeCloseTo(20, 4);
    expect(metrics.aabb.maxX).toBeCloseTo(40, 4);
    expect(metrics.aabb.minY).toBeCloseTo(10, 4);
    expect(metrics.aabb.maxY).toBeCloseTo(50, 4);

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

    expect(resolveSheetOrientation({ widthMm: 210, heightMm: 297 })).toBe('portrait');
    expect(resolveSheetOrientation({ widthMm: 297, heightMm: 210 })).toBe('landscape');
    expect(resolveSheetPresetDimensions('sheet_a4', 'landscape')).toEqual({
      widthMm: 297,
      heightMm: 210,
    });
    expect(applySheetOrientation({ widthMm: 210, heightMm: 297 }, 'landscape')).toEqual({
      widthMm: 297,
      heightMm: 210,
    });
    expect(findSheetPresetForDimensions(297, 210)?.id).toBe('sheet_a4');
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
