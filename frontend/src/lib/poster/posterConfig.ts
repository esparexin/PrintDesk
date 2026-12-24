import { STANDARD_SHEET_PRESETS } from '@printdesk/contracts';
import { mmToPixelsAtDpi } from '@printdesk/print-engine';

export type PosterThemeId = 'blue-green' | 'green-orange' | 'purple-pink' | 'black-white';
export type PosterPaperSizeId = 'a4' | 'a5';
export type PosterExportFormat = 'pdf' | 'png';

export interface PosterThemeDefinition {
  readonly id: PosterThemeId;
  readonly label: string;
  readonly subtitle: string;
  readonly paperBg: string;
  readonly primary: string;
  readonly secondary: string;
  readonly tintBg: string;
  readonly highlightBg: string;
  readonly highlightBorder: string;
  readonly text: string;
  readonly muted: string;
  readonly border: string;
  readonly qrDark: string;
  readonly qrLight: string;
  readonly monochrome: boolean;
  readonly whatsappBubble: string;
  readonly slashColor: string;
}

export interface PosterPaperSpec {
  readonly id: PosterPaperSizeId;
  readonly label: string;
  readonly presetId: 'sheet_a4' | 'sheet_a5';
  readonly widthMm: number;
  readonly heightMm: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly widthPt: number;
  readonly heightPt: number;
}

export const POSTER_EXPORT_DPI = 300 as const;
export const POSTER_QR_QUIET_ZONE_MODULES = 4 as const;

const PT_PER_MM = 72 / 25.4;

function buildPaperSpec(
  id: PosterPaperSizeId,
  label: string,
  presetId: 'sheet_a4' | 'sheet_a5',
): PosterPaperSpec {
  const preset = STANDARD_SHEET_PRESETS.find((item) => item.id === presetId);
  if (!preset) {
    throw new Error(`Missing sheet preset ${presetId}`);
  }
  return {
    id,
    label,
    presetId,
    widthMm: preset.widthMm,
    heightMm: preset.heightMm,
    widthPx: mmToPixelsAtDpi(preset.widthMm, POSTER_EXPORT_DPI),
    heightPx: mmToPixelsAtDpi(preset.heightMm, POSTER_EXPORT_DPI),
    widthPt: Number((preset.widthMm * PT_PER_MM).toFixed(2)),
    heightPt: Number((preset.heightMm * PT_PER_MM).toFixed(2)),
  };
}

export const POSTER_PAPER_SIZES: readonly PosterPaperSpec[] = [
  buildPaperSpec('a4', 'A4 (210 × 297 mm)', 'sheet_a4'),
  buildPaperSpec('a5', 'A5 (148 × 210 mm)', 'sheet_a5'),
];

export const POSTER_EXPORT_FORMATS: ReadonlyArray<{
  readonly id: PosterExportFormat;
  readonly label: string;
  readonly mimeType: string;
}> = [
  { id: 'pdf', label: 'PDF', mimeType: 'application/pdf' },
  { id: 'png', label: 'PNG', mimeType: 'image/png' },
];

export const POSTER_THEMES: readonly PosterThemeDefinition[] = [
  {
    id: 'blue-green',
    label: 'Blue & Green',
    subtitle: 'Professional',
    paperBg: '#ffffff',
    primary: '#1d4ed8',
    secondary: '#047857',
    tintBg: '#eff6ff',
    highlightBg: '#ecfdf5',
    highlightBorder: '#6ee7b7',
    text: '#0f172a',
    muted: '#475569',
    border: '#bfdbfe',
    qrDark: '#000000',
    qrLight: '#ffffff',
    monochrome: false,
    whatsappBubble: '#25d366',
    slashColor: '#dc2626',
  },
  {
    id: 'green-orange',
    label: 'Green & Orange',
    subtitle: 'Attractive',
    paperBg: '#ffffff',
    primary: '#15803d',
    secondary: '#ea580c',
    tintBg: '#f0fdf4',
    highlightBg: '#fff7ed',
    highlightBorder: '#fdba74',
    text: '#111827',
    muted: '#4b5563',
    border: '#bbf7d0',
    qrDark: '#000000',
    qrLight: '#ffffff',
    monochrome: false,
    whatsappBubble: '#25d366',
    slashColor: '#dc2626',
  },
  {
    id: 'purple-pink',
    label: 'Purple & Pink',
    subtitle: 'Modern',
    paperBg: '#ffffff',
    primary: '#6d28d9',
    secondary: '#db2777',
    tintBg: '#f5f3ff',
    highlightBg: '#fdf2f8',
    highlightBorder: '#f9a8d4',
    text: '#1e1b4b',
    muted: '#4c1d95',
    border: '#ddd6fe',
    qrDark: '#000000',
    qrLight: '#ffffff',
    monochrome: false,
    whatsappBubble: '#25d366',
    slashColor: '#dc2626',
  },
  {
    id: 'black-white',
    label: 'Black & White',
    subtitle: 'Ink-friendly',
    paperBg: '#ffffff',
    primary: '#111827',
    secondary: '#111827',
    tintBg: '#f9fafb',
    highlightBg: '#f9fafb',
    highlightBorder: '#111827',
    text: '#000000',
    muted: '#374151',
    border: '#111827',
    qrDark: '#000000',
    qrLight: '#ffffff',
    monochrome: true,
    whatsappBubble: '#111827',
    slashColor: '#111827',
  },
];

export const POSTER_COPY = {
  headline: 'ప్రింట్ కావాలా?',
  subtitle: 'సులభంగా మీ ఫైల్స్ పంపండి!',
  qrInstruction: 'ఇక్కడ స్కాన్ చేసి అప్‌లోడ్ చేయండి',
  noWhatsappText: 'అవసరం లేదు!',
  noWhatsappAria: 'No WhatsApp required',
  noPhoneText: 'నంబర్ షేర్ చేయాల్సిన అవసరం లేదు!',
  noPhoneAria: 'No phone number sharing required',
  poweredBy: 'Powered by',
} as const;

export const POSTER_WHATSAPP_BUBBLE_PATH =
  'M12 2a9.9 9.9 0 0 0-8.5 15l-1.2 4.3 4.4-1.2A9.9 9.9 0 1 0 12 2Zm5.6 14c-.2.7-1.2 1.3-1.9 1.4-.5.1-1.2.1-1.9-.1-.5-.2-1.1-.4-1.9-.7-3.3-1.4-5.4-4.8-5.6-5-.2-.2-1.3-1.8-1.3-3.4 0-1.6.8-2.4 1.1-2.7.3-.3.7-.4.9-.4h.7c.2 0 .5-.1.7.5.3.7.9 2.3 1 2.4.1.2.1.4 0 .6-.1.2-.2.3-.4.5l-.5.6c-.2.2-.3.4-.1.7.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.4 2.6 1.6.3.1.5.1.7-.1.2-.2.8-.9 1-1.2.2-.3.4-.3.7-.2.3.1 1.9.9 2.2 1.1.3.2.5.2.6.4.1.1.1.7-.1 1.4Z';

export function getPosterTheme(themeId: PosterThemeId): PosterThemeDefinition {
  return POSTER_THEMES.find((theme) => theme.id === themeId) ?? POSTER_THEMES[0]!;
}

export function getPosterPaperSpec(paperId: PosterPaperSizeId): PosterPaperSpec {
  return POSTER_PAPER_SIZES.find((paper) => paper.id === paperId) ?? POSTER_PAPER_SIZES[0]!;
}
