'use client';

import {
  POSTER_EXPORT_FORMATS,
  POSTER_PAPER_SIZES,
  POSTER_THEMES,
  type PosterExportFormat,
  type PosterPaperSizeId,
  type PosterPaperSpec,
  type PosterThemeId,
} from '../../lib/poster/posterConfig';
import { Button } from '../ui/Button';
import { StatusBanner } from '../ui/StatusBanner';
import { TabList } from '../ui/TabList';

export interface ShopPosterControlsProps {
  themeId: PosterThemeId;
  paperSize: PosterPaperSizeId;
  format: PosterExportFormat;
  activePaper: PosterPaperSpec;
  disabled: boolean;
  error: string | null;
  notice: string | null;
  onSelectTheme: (themeId: PosterThemeId) => void;
  onSelectPaperSize: (paperSize: PosterPaperSizeId) => void;
  onSelectFormat: (format: PosterExportFormat) => void;
}

/**
 * Accessible colour theme, paper size, and export format selector panel for shop QR posters.
 */
export function ShopPosterControls({
  themeId,
  paperSize,
  format,
  activePaper,
  disabled,
  error,
  notice,
  onSelectTheme,
  onSelectPaperSize,
  onSelectFormat,
}: ShopPosterControlsProps) {
  const specSummary =
    format === 'pdf'
      ? `${activePaper.id.toUpperCase()} PDF · ${activePaper.widthMm} × ${activePaper.heightMm} mm · 300 DPI`
      : `${activePaper.id.toUpperCase()} PNG · ${activePaper.widthPx} × ${activePaper.heightPx} px · 300 DPI`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
          Colour theme
        </span>
        <div role="radiogroup" aria-label="Poster colour theme" className="grid grid-cols-2 gap-2">
          {POSTER_THEMES.map((theme) => {
            const selected = theme.id === themeId;
            return (
              <Button
                key={theme.id}
                type="button"
                variant={selected ? 'primary' : 'secondary'}
                size="sm"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                onClick={() => onSelectTheme(theme.id)}
                className="justify-start gap-2 px-2.5 text-left"
              >
                <span
                  aria-hidden="true"
                  className="flex h-4 w-4 shrink-0 overflow-hidden rounded-full border border-[var(--color-border-strong)]"
                >
                  <span className="h-4 w-2" style={{ backgroundColor: theme.primary }} />
                  <span className="h-4 w-2" style={{ backgroundColor: theme.secondary }} />
                </span>
                <span className="min-w-0 truncate">
                  <span className="block truncate text-xs font-semibold">{theme.label}</span>
                </span>
              </Button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
          Paper size
        </span>
        <TabList
          label="Poster paper size"
          variant="segmented"
          value={paperSize}
          onChange={onSelectPaperSize}
          items={POSTER_PAPER_SIZES.map((p) => ({
            value: p.id,
            label: p.id.toUpperCase(),
            disabled,
          }))}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
          File format
        </span>
        <TabList
          label="Poster file format"
          variant="segmented"
          value={format}
          onChange={onSelectFormat}
          items={POSTER_EXPORT_FORMATS.map((f) => ({
            value: f.id,
            label: f.label,
            disabled,
          }))}
        />
      </div>

      <p className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs text-[var(--color-text-secondary)] tabular-nums">
        {specSummary}
      </p>

      {error && <StatusBanner tone="error" message={error} />}
      {notice && <StatusBanner tone="success" message={notice} />}
    </div>
  );
}
