export const PHOTO_PRESET_CATEGORIES = ['freeform', 'passport', 'print'] as const;
export type PhotoPresetCategory = (typeof PHOTO_PRESET_CATEGORIES)[number];

export interface PhotoPresetDefinition {
  id: string;
  label: string;
  widthMm: number | null;
  heightMm: number | null;
  category: PhotoPresetCategory;
}

export const STANDARD_PHOTO_PRESETS: readonly PhotoPresetDefinition[] = [
  { id: 'freeform', label: 'Freeform', widthMm: null, heightMm: null, category: 'freeform' },
  {
    id: 'passport_35x45',
    label: 'Passport 35×45 mm',
    widthMm: 35,
    heightMm: 45,
    category: 'passport',
  },
  {
    id: 'passport_2x2',
    label: 'US / Visa 2×2 in',
    widthMm: 50.8,
    heightMm: 50.8,
    category: 'passport',
  },
  {
    id: 'stamp_25x30',
    label: 'Stamp 25×30 mm',
    widthMm: 25,
    heightMm: 30,
    category: 'passport',
  },
  { id: 'photo_3_5x5', label: '3.5×5 in', widthMm: 88.9, heightMm: 127, category: 'print' },
  { id: 'photo_4x6', label: '4×6 in', widthMm: 101.6, heightMm: 152.4, category: 'print' },
  { id: 'photo_5x7', label: '5×7 in', widthMm: 127, heightMm: 177.8, category: 'print' },
  { id: 'photo_6x8', label: '6×8 in', widthMm: 152.4, heightMm: 203.2, category: 'print' },
  { id: 'photo_8x10', label: '8×10 in', widthMm: 203.2, heightMm: 254, category: 'print' },
  { id: 'photo_8x12', label: '8×12 in', widthMm: 203.2, heightMm: 304.8, category: 'print' },
];

export const STANDARD_SHEET_PRESETS = [
  { id: 'sheet_a3', label: 'A3 Sheet (297×420 mm)', widthMm: 297, heightMm: 420 },
  { id: 'sheet_a4', label: 'A4 Sheet (210×297 mm)', widthMm: 210, heightMm: 297 },
  { id: 'sheet_a5', label: 'A5 Sheet (148×210 mm)', widthMm: 148, heightMm: 210 },
  { id: 'sheet_letter', label: 'Letter Sheet (8.5×11 in)', widthMm: 215.9, heightMm: 279.4 },
  { id: 'sheet_4x6', label: '4×6 in Sheet', widthMm: 101.6, heightMm: 152.4 },
  { id: 'sheet_5x7', label: '5×7 in Sheet', widthMm: 127, heightMm: 177.8 },
  { id: 'sheet_6x8', label: '6×8 in Sheet', widthMm: 152.4, heightMm: 203.2 },
] as const;

export const SHEET_ORIENTATIONS = ['portrait', 'landscape'] as const;
export type SheetOrientation = (typeof SHEET_ORIENTATIONS)[number];

/** Resolves sheet orientation from physical canvas dimensions. */
export function resolveSheetOrientation(canvas: {
  widthMm: number;
  heightMm: number;
}): SheetOrientation {
  return canvas.widthMm > canvas.heightMm ? 'landscape' : 'portrait';
}

/** Computes oriented sheet dimensions from a centralized preset definition. */
export function resolveSheetPresetDimensions(
  presetId: string,
  orientation: SheetOrientation,
): { widthMm: number; heightMm: number } | null {
  const preset = STANDARD_SHEET_PRESETS.find((s) => s.id === presetId);
  if (!preset) return null;
  const minSide = Math.min(preset.widthMm, preset.heightMm);
  const maxSide = Math.max(preset.widthMm, preset.heightMm);
  return orientation === 'landscape'
    ? { widthMm: maxSide, heightMm: minSide }
    : { widthMm: minSide, heightMm: maxSide };
}

/** Applies Portrait or Landscape orientation to existing sheet dimensions without altering items. */
export function applySheetOrientation(
  canvas: { widthMm: number; heightMm: number },
  orientation: SheetOrientation,
): { widthMm: number; heightMm: number } {
  const minSide = Math.min(canvas.widthMm, canvas.heightMm);
  const maxSide = Math.max(canvas.widthMm, canvas.heightMm);
  return orientation === 'landscape'
    ? { widthMm: maxSide, heightMm: minSide }
    : { widthMm: minSide, heightMm: maxSide };
}

/** Finds a standard sheet preset matching physical dimensions in either orientation. */
export function findSheetPresetForDimensions(
  widthMm: number,
  heightMm: number,
): (typeof STANDARD_SHEET_PRESETS)[number] | undefined {
  return STANDARD_SHEET_PRESETS.find(
    (p) =>
      (p.widthMm === widthMm && p.heightMm === heightMm) ||
      (p.widthMm === heightMm && p.heightMm === widthMm),
  );
}

export interface PassportBiometricStandard {
  presetId: 'passport_35x45' | 'passport_2x2' | 'stamp_25x30';
  standardName: string;
  headHeightMinRatio: number;
  headHeightMaxRatio: number;
  targetHeadHeightRatio: number;
  eyeFromTopRatio: number;
  blazeFaceToCrownMultiplier: number;
}

export const PASSPORT_BIOMETRIC_STANDARDS: Record<
  PassportBiometricStandard['presetId'],
  PassportBiometricStandard
> = {
  passport_35x45: {
    presetId: 'passport_35x45',
    standardName: 'ICAO / ISO 35×45 mm',
    headHeightMinRatio: 0.7,
    headHeightMaxRatio: 0.8,
    targetHeadHeightRatio: 0.74,
    eyeFromTopRatio: 0.42,
    blazeFaceToCrownMultiplier: 1.24,
  },
  passport_2x2: {
    presetId: 'passport_2x2',
    standardName: 'US Visa 2×2 in',
    headHeightMinRatio: 0.5,
    headHeightMaxRatio: 0.69,
    targetHeadHeightRatio: 0.6,
    eyeFromTopRatio: 0.375,
    blazeFaceToCrownMultiplier: 1.24,
  },
  stamp_25x30: {
    presetId: 'stamp_25x30',
    standardName: 'Stamp 25×30 mm',
    headHeightMinRatio: 0.68,
    headHeightMaxRatio: 0.8,
    targetHeadHeightRatio: 0.74,
    eyeFromTopRatio: 0.42,
    blazeFaceToCrownMultiplier: 1.24,
  },
};

export function getPhotoPresetById(presetId: string): PhotoPresetDefinition | undefined {
  return STANDARD_PHOTO_PRESETS.find((preset) => preset.id === presetId);
}

export function isPassportPhotoPreset(presetId: string): boolean {
  return getPhotoPresetById(presetId)?.category === 'passport';
}

export function getPassportBiometricStandard(presetId: string): PassportBiometricStandard {
  if (presetId === 'passport_2x2' || presetId === 'stamp_25x30') {
    return PASSPORT_BIOMETRIC_STANDARDS[presetId];
  }
  return PASSPORT_BIOMETRIC_STANDARDS.passport_35x45;
}

export interface SheetPointMm {
  x: number;
  y: number;
}

export interface RotatedRectMetrics {
  cx: number;
  cy: number;
  corners: readonly [SheetPointMm, SheetPointMm, SheetPointMm, SheetPointMm];
  aabb: { minX: number; minY: number; maxX: number; maxY: number };
}

/** Rotates a 2D vector by `rotationDeg` degrees (use `-rotationDeg` to project into local axes). */
export function rotateSheetVector(x: number, y: number, rotationDeg: number): SheetPointMm {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** Computes rotated corner points and axis-aligned sheet bounds for a placement rectangle. */
export function getRotatedRectMetrics(
  rect: { xMm: number; yMm: number; widthMm: number; heightMm: number },
  rotationDeg: number,
): RotatedRectMetrics {
  const cx = rect.xMm + rect.widthMm / 2;
  const cy = rect.yMm + rect.heightMm / 2;
  const hw = rect.widthMm / 2;
  const hh = rect.heightMm / 2;
  const project = (lx: number, ly: number): SheetPointMm => {
    const rot = rotateSheetVector(lx, ly, rotationDeg);
    return { x: cx + rot.x, y: cy + rot.y };
  };
  const corners = [project(-hw, -hh), project(hw, -hh), project(hw, hh), project(-hw, hh)] as const;
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  return {
    cx,
    cy,
    corners,
    aabb: {
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
    },
  };
}
