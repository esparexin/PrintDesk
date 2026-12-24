'use client';

import { useId } from 'react';
import { useNativeModalDialog } from '../../hooks/useNativeModalDialog';
import { useShopPoster } from '../../hooks/useShopPoster';
import { Button } from '../ui/Button';
import { ShopPosterControls } from './ShopPosterControls';
import { ShopPosterPreview } from './ShopPosterPreview';

export interface ShopPosterModalProps {
  open: boolean;
  shopId: string;
  shopName: string;
  shopSlug: string;
  publicUrl: string;
  onClose: () => void;
}

/**
 * Responsive on-demand Telugu QR poster customizer and 300 DPI PDF/PNG downloader.
 */
export function ShopPosterModal({
  open,
  shopId,
  shopName,
  shopSlug,
  publicUrl,
  onClose,
}: ShopPosterModalProps) {
  const dialogRef = useNativeModalDialog(open);
  const titleId = useId();
  const poster = useShopPoster({ open, shopId, shopName, shopSlug, publicUrl });
  const actionLabel = poster.exporting
    ? 'Preparing Poster…'
    : `Download Poster (${poster.activePaper.id.toUpperCase()} · ${poster.format.toUpperCase()})`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!poster.exporting) onClose();
      }}
      onClick={(event) => {
        if (!poster.exporting && event.target === dialogRef.current) onClose();
      }}
      className="m-0 hidden h-dvh w-full max-h-none max-w-none flex-col overflow-hidden bg-[var(--color-surface)] p-0 text-[var(--color-text-primary)] shadow-[var(--shadow-md)] open:flex sm:m-auto sm:h-auto sm:max-h-[92dvh] sm:w-[min(100%-2rem,54rem)] sm:rounded-[var(--radius-lg)] sm:border sm:border-[var(--color-border-subtle)]"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2
            id={titleId}
            className="truncate text-base font-semibold text-[var(--color-text-primary)]"
          >
            Telugu Shop QR Poster
          </h2>
          <p className="truncate text-xs text-[var(--color-text-secondary)]">
            {shopName} · Print-ready A4 / A5 poster
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={poster.exporting}
          onClick={onClose}
          aria-label="Close poster customizer"
          className="shrink-0"
        >
          Close
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-12 sm:items-start">
          <div className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-canvas)] p-3 sm:col-span-7 sm:p-4">
            <ShopPosterPreview
              shopName={shopName}
              qrMatrix={poster.qrMatrix}
              theme={poster.activeTheme}
              paper={poster.activePaper}
            />
          </div>
          <div className="sm:col-span-5">
            <ShopPosterControls
              themeId={poster.themeId}
              paperSize={poster.paperSize}
              format={poster.format}
              activePaper={poster.activePaper}
              disabled={poster.exporting}
              error={poster.error}
              notice={poster.notice}
              onSelectTheme={poster.setThemeId}
              onSelectPaperSize={poster.setPaperSize}
              onSelectFormat={poster.setFormat}
            />
          </div>
        </div>
      </div>

      <footer className="flex shrink-0 flex-col gap-2 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3">
        <span className="hidden text-xs text-[var(--color-text-secondary)] sm:inline">
          Black QR on white with 4-module quiet zone · Official Palnadu.dev footer
        </span>
        <Button
          variant="primary"
          disabled={poster.exporting || poster.loadingPreview || !poster.qrMatrix}
          onClick={() => void poster.downloadPoster()}
          className="w-full sm:w-auto"
        >
          {actionLabel}
        </Button>
      </footer>
    </dialog>
  );
}
