import {
  DEFAULT_PRINT_PREFERENCES,
  PRINT_COLOR_MODES,
  PRINT_DUPLEX_MODES,
  PRINT_ORIENTATIONS,
  PRINT_PAPER_SIZES,
  PRINT_PAPER_SPEC,
  PRINT_POLICY,
  PRINT_SCALING_MODES,
  PrintPreferencesSchema,
  type OperatorOrderFileDto,
  type PrintColorMode,
  type PrintDuplexMode,
  type PrintOrientation,
  type PrintPaperSize,
  type PrintPreferences,
  type PrintScaling,
} from '@printdesk/contracts';

export const PAPER_SIZE_OPTIONS = PRINT_PAPER_SIZES.map((value) => ({
  value,
  label: PRINT_PAPER_SPEC[value].label,
}));

export const ORIENTATION_LABELS: Record<PrintOrientation, string> = {
  PORTRAIT: 'Portrait',
  LANDSCAPE: 'Landscape',
};

export const SCALING_LABELS: Record<PrintScaling, string> = {
  FIT_TO_PAGE: 'Fit to page',
  ACTUAL_SIZE: 'Actual size',
};

export const COLOR_MODE_LABELS: Record<PrintColorMode, string> = {
  COLOR: 'Color',
  MONOCHROME: 'Black & White',
};

export const DUPLEX_LABELS: Record<PrintDuplexMode, string> = {
  SINGLE_SIDED: 'Single-sided',
  DOUBLE_SIDED: 'Double-sided',
};

export const PRINT_SELECT_LISTS = {
  orientations: PRINT_ORIENTATIONS.map((value) => ({ value, label: ORIENTATION_LABELS[value] })),
  scalings: PRINT_SCALING_MODES.map((value) => ({ value, label: SCALING_LABELS[value] })),
  colorModes: PRINT_COLOR_MODES.map((value) => ({ value, label: COLOR_MODE_LABELS[value] })),
  duplexModes: PRINT_DUPLEX_MODES.map((value) => ({ value, label: DUPLEX_LABELS[value] })),
} as const;

/** Validates and clamps print preferences against shared PrintPreferencesSchema. */
export function validatePrintPreferences(candidate: PrintPreferences): PrintPreferences {
  const parsed = PrintPreferencesSchema.safeParse(candidate);
  if (parsed.success) return parsed.data;
  const clampedCopies = Math.min(
    PRINT_POLICY.maxCopies,
    Math.max(PRINT_POLICY.minCopies, Math.round(candidate.copies || 1)),
  );
  return { ...DEFAULT_PRINT_PREFERENCES, ...candidate, copies: clampedCopies };
}

/** Suggests initial preferences from customer order instructions while keeping manual overrides free. */
export function deriveInitialPrintPreferences(printInstructions: string): PrintPreferences {
  const lower = printInstructions.toLowerCase();
  let paperSize: PrintPaperSize = DEFAULT_PRINT_PREFERENCES.paperSize;
  if (/\b4\s*[x×]\s*6\b/.test(lower)) paperSize = 'PHOTO_4X6';
  else if (/\b5\s*[x×]\s*7\b/.test(lower)) paperSize = 'PHOTO_5X7';
  else if (/\bletter\b/.test(lower)) paperSize = 'LETTER';
  else if (/\ba5\b/.test(lower)) paperSize = 'A5';

  const orientation: PrintOrientation = /\blandscape\b/.test(lower) ? 'LANDSCAPE' : 'PORTRAIT';
  const scaling: PrintScaling = /\bactual\s*size|100%\b/.test(lower)
    ? 'ACTUAL_SIZE'
    : 'FIT_TO_PAGE';
  const colorMode: PrintColorMode =
    /\b(black\s*(?:&|and)\s*white|b\s*&\s*w|grayscale|greyscale|monochrome)\b/.test(lower)
      ? 'MONOCHROME'
      : 'COLOR';
  const duplex: PrintDuplexMode =
    /\b(double[-\s]?sided|duplex|both\s+sides|front\s+and\s+back)\b/.test(lower)
      ? 'DOUBLE_SIDED'
      : 'SINGLE_SIDED';

  const copyMatch = /\b(\d{1,2})\s*(?:copies|copy|sets|x)\b/.exec(lower);
  const rawCopies = copyMatch?.[1] ? Number(copyMatch[1]) : PRINT_POLICY.defaultCopies;
  const copies =
    rawCopies >= PRINT_POLICY.minCopies && rawCopies <= PRINT_POLICY.maxCopies
      ? rawCopies
      : PRINT_POLICY.defaultCopies;

  return validatePrintPreferences({ paperSize, orientation, scaling, colorMode, duplex, copies });
}

/** Builds clean CSS aspect ratio string and @page size token for image print previews. */
export function getPaperFrameMetrics(prefs: PrintPreferences): {
  aspectRatio: string;
  cssPageSize: string;
  marginMm: number;
} {
  const spec = PRINT_PAPER_SPEC[prefs.paperSize];
  const isLandscape = prefs.orientation === 'LANDSCAPE';
  const w = isLandscape ? spec.heightMm : spec.widthMm;
  const h = isLandscape ? spec.widthMm : spec.heightMm;
  const cssPageSize = `${spec.cssPageSize} ${isLandscape ? 'landscape' : 'portrait'}`;
  const isPhoto = prefs.paperSize === 'PHOTO_4X6' || prefs.paperSize === 'PHOTO_5X7';
  return { aspectRatio: `${w} / ${h}`, cssPageSize, marginMm: isPhoto ? 2 : 8 };
}

export function classifySelectedPrintFiles(files: readonly OperatorOrderFileDto[]): {
  pdfFiles: OperatorOrderFileDto[];
  imageFiles: OperatorOrderFileDto[];
  allImagesOnly: boolean;
} {
  const pdfFiles = files.filter((f) => f.mimeType === 'application/pdf');
  const imageFiles = files.filter((f) => f.mimeType !== 'application/pdf');
  return { pdfFiles, imageFiles, allImagesOnly: pdfFiles.length === 0 && imageFiles.length > 0 };
}
