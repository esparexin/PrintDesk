'use client';

import Image from 'next/image';
import type { RefObject } from 'react';
import type { PrintPreferences } from '@printdesk/contracts';
import { getPaperFrameMetrics } from '../../lib/print/printPreferences';
import type { LoadedPrintFileEntry } from '../../lib/print/printWorkspaceState';
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';

export interface PrintPreviewStageProps {
  entries: readonly LoadedPrintFileEntry[];
  activeIndex: number;
  activeEntry: LoadedPrintFileEntry | null;
  prefs: PrintPreferences;
  pdfIframeRef: RefObject<HTMLIFrameElement | null>;
  onSelectIndex: (idx: number) => void;
  onRetryLoad: () => void;
  onDecodeFailed: (fileId: string) => void;
}

/**
 * Watermark-free customer document and image print preview stage with multi-file tabs.
 */
export function PrintPreviewStage({
  entries,
  activeIndex,
  activeEntry,
  prefs,
  pdfIframeRef,
  onSelectIndex,
  onRetryLoad,
  onDecodeFailed,
}: PrintPreviewStageProps) {
  const frame = getPaperFrameMetrics(prefs);
  const isGrayscale = prefs.colorMode === 'MONOCHROME';
  const isActualSize = prefs.scaling === 'ACTUAL_SIZE';

  return (
    <div className="flex flex-col gap-3">
      {entries.length > 1 && (
        <div
          role="tablist"
          aria-label="Selected files to preview"
          className="flex gap-1.5 overflow-x-auto pb-0.5"
        >
          {entries.map((entry, idx) => (
            <button
              key={entry.file.assetId}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              onClick={() => onSelectIndex(idx)}
              className={`min-h-11 shrink-0 cursor-pointer rounded-[var(--radius-md)] border px-3 py-1.5 text-xs font-medium ${
                idx === activeIndex
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]'
                  : 'border-[var(--color-border-subtle)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
              }`}
            >
              {idx + 1}. {entry.file.originalFilename}
            </button>
          ))}
        </div>
      )}

      {!activeEntry || activeEntry.status === 'loading' ? (
        <LoadingState message="Loading secure print preview…" />
      ) : activeEntry.status !== 'ready' || !activeEntry.objectUrl ? (
        <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] p-4">
          <StatusBanner
            tone="error"
            message={activeEntry.error ?? 'Unable to display preview for this file.'}
          />
          {activeEntry.status === 'error' && (
            <div>
              <Button variant="secondary" onClick={onRetryLoad}>
                Retry download
              </Button>
            </div>
          )}
        </div>
      ) : activeEntry.file.mimeType === 'application/pdf' ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
            <span className="truncate font-medium text-[var(--color-text-primary)]">
              {activeEntry.file.originalFilename}
            </span>
            <a
              href={activeEntry.objectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 font-medium text-[var(--color-accent)] underline underline-offset-2"
            >
              Open PDF in tab
            </a>
          </div>
          <iframe
            ref={pdfIframeRef}
            src={activeEntry.objectUrl}
            title={`Print preview for ${activeEntry.file.originalFilename}`}
            className="h-[400px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-white sm:h-[520px]"
          />
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3 sm:p-5">
          <div
            style={{ aspectRatio: frame.aspectRatio, padding: `${frame.marginMm}px` }}
            className="flex max-h-[420px] w-full max-w-[340px] items-center justify-center overflow-hidden border border-[var(--color-border-strong)] bg-white shadow-sm sm:max-h-[480px]"
          >
            <Image
              src={activeEntry.objectUrl}
              alt={activeEntry.file.originalFilename}
              width={800}
              height={800}
              unoptimized
              onError={() => onDecodeFailed(activeEntry.file.id)}
              style={{ filter: isGrayscale ? 'grayscale(100%)' : undefined }}
              className={
                isActualSize ? 'max-h-full max-w-full object-none' : 'h-full w-full object-contain'
              }
            />
          </div>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {activeEntry.file.originalFilename} · Original quality, zero watermarks
          </p>
        </div>
      )}
    </div>
  );
}
