import { z } from 'zod';

export const PHYSICAL_DIMENSION_UNITS = ['mm', 'cm', 'in'] as const;
export const PhysicalDimensionUnitSchema = z.enum(PHYSICAL_DIMENSION_UNITS);
export type PhysicalDimensionUnit = z.infer<typeof PhysicalDimensionUnitSchema>;

export const MASK_BRUSH_MODES = ['keep', 'erase'] as const;
export const MaskBrushModeSchema = z.enum(MASK_BRUSH_MODES);
export type MaskBrushMode = z.infer<typeof MaskBrushModeSchema>;

export const BACKGROUND_MODES = ['original', 'transparent', 'solid'] as const;
export const BackgroundModeSchema = z.enum(BACKGROUND_MODES);
export type BackgroundMode = z.infer<typeof BackgroundModeSchema>;

export const MaskBrushPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

export const MaskBrushStrokeSchema = z.object({
  mode: MaskBrushModeSchema,
  radiusNorm: z.number().min(0.005).max(0.15),
  points: z.array(MaskBrushPointSchema).min(1).max(256),
});
export type MaskBrushStroke = z.infer<typeof MaskBrushStrokeSchema>;

export const BackgroundReplacementSpecSchema = z.object({
  mode: BackgroundModeSchema.default('original'),
  fillColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#ffffff'),
  threshold: z.number().min(0.1).max(0.9).default(0.5),
  featherPx: z.number().min(0).max(16).default(2),
  brushStrokes: z.array(MaskBrushStrokeSchema).max(64).default([]),
});
export type BackgroundReplacementSpec = z.infer<typeof BackgroundReplacementSpecSchema>;

export const EDITOR_RESOURCE_LIMITS = {
  maxWorkingImagePixels: 16_000_000,
  defaultPreviewMaxEdgePx: 1280,
  maxWorkers: 2,
  maxUndoHistory: 25,
  maxLayoutsPerOrder: 25,
  maxItemsPerLayout: 120,
  maxPagesPerLayout: 20,
} as const;

export const STANDARD_PHOTO_PRESETS = [
  { id: 'freeform', label: 'Freeform', widthMm: null, heightMm: null },
  { id: 'passport_35x45', label: 'Passport 35×45 mm', widthMm: 35, heightMm: 45 },
  { id: 'passport_2x2', label: 'US / Visa 2×2 in', widthMm: 50.8, heightMm: 50.8 },
  { id: 'stamp_25x30', label: 'Stamp 25×30 mm', widthMm: 25, heightMm: 30 },
  { id: 'photo_3_5x5', label: '3.5×5 in', widthMm: 88.9, heightMm: 127 },
  { id: 'photo_4x6', label: '4×6 in', widthMm: 101.6, heightMm: 152.4 },
  { id: 'photo_5x7', label: '5×7 in', widthMm: 127, heightMm: 177.8 },
] as const;

export const STANDARD_SHEET_PRESETS = [
  { id: 'sheet_a3', label: 'A3 Sheet (297×420 mm)', widthMm: 297, heightMm: 420 },
  { id: 'sheet_a4', label: 'A4 Sheet (210×297 mm)', widthMm: 210, heightMm: 297 },
  { id: 'sheet_a5', label: 'A5 Sheet (148×210 mm)', widthMm: 148, heightMm: 210 },
  { id: 'sheet_letter', label: 'Letter Sheet (8.5×11 in)', widthMm: 215.9, heightMm: 279.4 },
  { id: 'sheet_4x6', label: '4×6 in Sheet', widthMm: 101.6, heightMm: 152.4 },
  { id: 'sheet_5x7', label: '5×7 in Sheet', widthMm: 127, heightMm: 177.8 },
  { id: 'sheet_6x8', label: '6×8 in Sheet', widthMm: 152.4, heightMm: 203.2 },
] as const;

export const NormalizedPointSchema = z.object({
  x: z.number().min(-0.25).max(1.25),
  y: z.number().min(-0.25).max(1.25),
});
export type NormalizedPoint = z.infer<typeof NormalizedPointSchema>;

export const PerspectiveQuadSchema = z.object({
  tl: NormalizedPointSchema,
  tr: NormalizedPointSchema,
  br: NormalizedPointSchema,
  bl: NormalizedPointSchema,
});
export type PerspectiveQuad = z.infer<typeof PerspectiveQuadSchema>;

export const NormalizedCropRectSchema = z.object({
  x: z.number().min(0).max(0.98),
  y: z.number().min(0).max(0.98),
  width: z.number().min(0.02).max(1),
  height: z.number().min(0.02).max(1),
  aspectLocked: z.boolean().default(false),
  targetAspectRatio: z.number().positive().max(20).nullable().default(null),
  presetId: z.string().trim().min(1).max(40).default('freeform'),
});
export type NormalizedCropRect = z.infer<typeof NormalizedCropRectSchema>;

export const ImageAdjustmentsSchema = z.object({
  brightness: z.number().min(-100).max(100).default(0),
  contrast: z.number().min(-100).max(100).default(0),
  exposure: z.number().min(-100).max(100).default(0),
  saturation: z.number().min(-100).max(100).default(0),
  temperature: z.number().min(-100).max(100).default(0),
  tint: z.number().min(-100).max(100).default(0),
  highlights: z.number().min(-100).max(100).default(0),
  shadows: z.number().min(-100).max(100).default(0),
  sharpening: z.number().min(0).max(100).default(0),
  noiseReduction: z.number().min(0).max(100).default(0),
  autoEnhanced: z.boolean().default(false),
});
export type ImageAdjustments = z.infer<typeof ImageAdjustmentsSchema>;

export const ImageTransformSchema = z.object({
  rotationDeg: z.number().min(-180).max(180).default(0),
  flipX: z.boolean().default(false),
  flipY: z.boolean().default(false),
  zoom: z.number().min(1).max(8).default(1),
  panX: z.number().min(-1).max(1).default(0),
  panY: z.number().min(-1).max(1).default(0),
  crop: NormalizedCropRectSchema,
  perspective: PerspectiveQuadSchema,
});
export type ImageTransform = z.infer<typeof ImageTransformSchema>;

export const DEFAULT_IMAGE_ADJUSTMENTS: ImageAdjustments = {
  brightness: 0,
  contrast: 0,
  exposure: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  sharpening: 0,
  noiseReduction: 0,
  autoEnhanced: false,
};

export const DEFAULT_PERSPECTIVE_QUAD: PerspectiveQuad = {
  tl: { x: 0, y: 0 },
  tr: { x: 1, y: 0 },
  br: { x: 1, y: 1 },
  bl: { x: 0, y: 1 },
};

export const DEFAULT_BACKGROUND_SPEC: BackgroundReplacementSpec = {
  mode: 'original',
  fillColor: '#ffffff',
  threshold: 0.5,
  featherPx: 2,
  brushStrokes: [],
};

export const DEFAULT_IMAGE_TRANSFORM: ImageTransform = {
  rotationDeg: 0,
  flipX: false,
  flipY: false,
  zoom: 1,
  panX: 0,
  panY: 0,
  crop: {
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    aspectLocked: false,
    targetAspectRatio: null,
    presetId: 'freeform',
  },
  perspective: DEFAULT_PERSPECTIVE_QUAD,
};

export const SHEET_DIMENSION_MM_SCHEMA = z.number().min(10).max(1000);
export const SHEET_SPACING_MM_SCHEMA = z.number().min(0).max(30);

export const SheetCanvasSpecSchema = z.object({
  presetId: z.string().trim().min(1).max(40).default('sheet_a4'),
  widthMm: SHEET_DIMENSION_MM_SCHEMA.default(210),
  heightMm: SHEET_DIMENSION_MM_SCHEMA.default(297),
  unit: PhysicalDimensionUnitSchema.default('mm'),
  showCuttingGuides: z.boolean().default(true),
  snapEnabled: z.boolean().default(true),
  spacingMm: SHEET_SPACING_MM_SCHEMA.default(3),
  marginMm: z.number().min(0).max(50).default(5),
  pageCount: z.number().int().min(1).max(EDITOR_RESOURCE_LIMITS.maxPagesPerLayout).default(1),
});
export type SheetCanvasSpec = z.infer<typeof SheetCanvasSpecSchema>;

export const IMAGE_FIT_MODES = ['fit', 'fill'] as const;
export type ImageFitMode = (typeof IMAGE_FIT_MODES)[number];

export const MIN_PHOTO_FRAME_MM = 5;
export const PHOTO_FRAME_MM_SCHEMA = z.number().min(MIN_PHOTO_FRAME_MM).max(1000);

export const LayoutPlacementSchema = z.object({
  id: z.string().trim().min(1).max(64),
  fileId: z.string().trim().min(1).max(64),
  assetId: z.string().trim().min(1).max(64),
  pageIndex: z
    .number()
    .int()
    .min(0)
    .max(EDITOR_RESOURCE_LIMITS.maxPagesPerLayout - 1),
  xMm: z.number().min(-500).max(1500),
  yMm: z.number().min(-500).max(1500),
  widthMm: PHOTO_FRAME_MM_SCHEMA,
  heightMm: PHOTO_FRAME_MM_SCHEMA,
  zIndex: z.number().int().min(0).max(1000),
  transform: ImageTransformSchema,
  adjustments: ImageAdjustmentsSchema,
  background: BackgroundReplacementSpecSchema.optional(),
  imageFit: z.enum(IMAGE_FIT_MODES).optional(),
  resizeAspectLocked: z.boolean().optional(),
});
export type LayoutPlacement = z.infer<typeof LayoutPlacementSchema>;

export function resolveSavedPlacementFit(item: LayoutPlacement): ImageFitMode {
  return item.imageFit ?? (item.transform.crop.aspectLocked ? 'fill' : 'fit');
}
