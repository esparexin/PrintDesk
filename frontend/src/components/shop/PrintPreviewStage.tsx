'use client';

import Image from 'next/image';
import type { RefObject } from 'react';
import type { LoadedPrintFileEntry } from '../../lib/print/printWorkspaceState';
import { Button, buttonClasses } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { TabList } from '../ui/TabList';

export interface PrintPreviewStageProps {
  entries: readonly LoadedPrintFileEntry[];
  activeIndex: number;
  activeEntry: LoadedPrintFileEntry | null;
  pdfIframeRef: RefObject<HTMLIFrameElement | null>;
  onSelectIndex: (idx: number) => void;
  onRetryLoad: () => void;
  onDecodeFailed: (fileId: string) => void;
  onPdfLoaded?: (objectUrl: string) => void;
}

/**
 * Watermark-free customer document and image print preview stage with multi-file tabs.
 */
export function PrintPreviewStage({
  entries,
  activeIndex,
  activeEntry,
  pdfIframeRef,
  onSelectIndex,
  onRetryLoad,
  onDecodeFailed,
  onPdfLoaded,
}: PrintPreviewStageProps) {
  const countLabel = entries.length > 1 ? ` · File ${activeIndex + 1} of ${entries.length}` : '';

  return (
    <div className="flex flex-col gap-3">
      {entries.length > 1 && (
        <TabList
          label="Selected files to preview"
          variant="subtle"
          size="sm"
          scrollable
          value={String(activeIndex)}
          onChange={(val) => onSelectIndex(Number(val))}
          items={entries.map((entry, idx) => ({
            value: String(idx),
            label: `${idx + 1}. ${entry.file.originalFilename}`,
          }))}
          className="pb-0.5"
        />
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
              <Button variant="secondary" size="sm" onClick={onRetryLoad}>
                Retry download
              </Button>
            </div>
          )}
        </div>
      ) : activeEntry.file.mimeType === 'application/pdf' ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
            <span className="min-w-0 truncate font-medium text-[var(--color-text-primary)]">
              {activeEntry.file.originalFilename}
              {countLabel}
            </span>
            <a
              href={activeEntry.objectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses('secondary', 'shrink-0', 'sm')}
            >
              Open PDF in tab
            </a>
          </div>
          <iframe
            ref={pdfIframeRef}
            src={activeEntry.objectUrl}
            onLoad={() => activeEntry.objectUrl && onPdfLoaded?.(activeEntry.objectUrl)}
            title={`Print preview for ${activeEntry.file.originalFilename}`}
            className="h-[56dvh] min-h-[380px] w-full max-h-[720px] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] sm:min-h-[480px]"
          />
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2.5 sm:p-4">
          <div className="flex max-h-[58dvh] w-full items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2 shadow-[var(--shadow-sm)]">
            <Image
              src={activeEntry.objectUrl}
              alt={activeEntry.file.originalFilename}
              width={800}
              height={800}
              unoptimized
              onError={() => onDecodeFailed(activeEntry.file.id)}
              className="h-auto max-h-[54dvh] w-auto max-w-full object-contain"
            />
          </div>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {activeEntry.file.originalFilename}
            {countLabel} · Original quality, zero watermarks
          </p>
        </div>
      )}
    </div>
  );
}
