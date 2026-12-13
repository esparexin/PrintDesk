import { STANDARD_SHEET_PRESETS, type SheetCanvasSpec } from '@printdesk/contracts';

export type InspectorSectionKey = 'paper' | 'crop' | 'adjust' | 'backdrop';

export type InspectorSectionState = Record<InspectorSectionKey, boolean>;

export const DEFAULT_INSPECTOR_SECTIONS: InspectorSectionState = {
  paper: false,
  crop: true,
  adjust: false,
  backdrop: false,
};

const STORAGE_KEY = 'printdesk:editor-inspector-sections:v1';

/** Reads remembered inspector disclosure booleans from sessionStorage without storing order data. */
export function loadInspectorSections(): InspectorSectionState {
  if (typeof window === 'undefined') return DEFAULT_INSPECTOR_SECTIONS;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_INSPECTOR_SECTIONS;
    const parsed = JSON.parse(raw) as Partial<Record<InspectorSectionKey, unknown>>;
    return {
      paper: typeof parsed.paper === 'boolean' ? parsed.paper : DEFAULT_INSPECTOR_SECTIONS.paper,
      crop: typeof parsed.crop === 'boolean' ? parsed.crop : DEFAULT_INSPECTOR_SECTIONS.crop,
      adjust:
        typeof parsed.adjust === 'boolean' ? parsed.adjust : DEFAULT_INSPECTOR_SECTIONS.adjust,
      backdrop:
        typeof parsed.backdrop === 'boolean'
          ? parsed.backdrop
          : DEFAULT_INSPECTOR_SECTIONS.backdrop,
    };
  } catch {
    return DEFAULT_INSPECTOR_SECTIONS;
  }
}

/** Persists inspector section disclosure state for the current browser session. */
export function saveInspectorSections(state: InspectorSectionState): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-browsing failures.
  }
}

export function formatPaperSummary(canvasSpec: SheetCanvasSpec): string {
  const preset =
    STANDARD_SHEET_PRESETS.find(
      (p) => p.widthMm === canvasSpec.widthMm && p.heightMm === canvasSpec.heightMm,
    )?.label.split(' ')[0] ?? 'Custom';
  return `${preset} · ${canvasSpec.widthMm}×${canvasSpec.heightMm} mm · ${canvasSpec.pageCount} pg`;
}

export function formatCropSummary(
  cropping: boolean,
  activeItem: { widthMm: number; heightMm: number } | null,
): string {
  if (cropping) return 'Cropping source';
  return activeItem ? `${activeItem.widthMm}×${activeItem.heightMm} mm` : 'None';
}
