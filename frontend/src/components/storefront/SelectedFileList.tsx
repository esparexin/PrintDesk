'use client';

import Image from 'next/image';
import { FILE_UPLOAD_POLICY } from '@printdesk/contracts';
import { formatFileSize } from '../../lib/orderFormatting';
import type { UploadQueueItem } from '../../lib/uploadQueueState';
import { TransferProgressBar } from '../ui/TransferProgressBar';

export interface SelectedFileListProps {
  items: readonly UploadQueueItem[];
  disabled?: boolean;
  onRemove: (clientFileId: string) => void;
}

const STATUS_LABEL: Record<UploadQueueItem['status'], string> = {
  ready: 'Ready',
  uploading: 'Uploading',
  uploaded: 'Uploaded',
  failed: 'Failed',
};

/**
 * Compact responsive queue showing file previews, exact filenames, byte progress, and removal.
 */
export function SelectedFileList({ items, disabled = false, onRemove }: SelectedFileListProps) {
  if (items.length === 0) return null;
  const totalBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
        <span>
          {items.length} / {FILE_UPLOAD_POLICY.maxFilesPerOrder} files
        </span>
        <span className="tabular-nums">{formatFileSize(totalBytes)} / 150 MB</span>
      </div>
      <ul className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
        {items.map((item) => (
          <li key={item.clientFileId} className="flex items-center gap-3 px-3 py-2.5">
            {item.previewUrl ? (
              <Image
                src={item.previewUrl}
                alt=""
                width={40}
                height={40}
                unoptimized
                className="h-10 w-10 shrink-0 rounded border border-[var(--color-border-subtle)] object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-[11px] font-semibold text-[var(--color-text-secondary)]"
              >
                {item.isPdf ? 'PDF' : 'IMG'}
              </span>
            )}

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[var(--color-text-primary)]">
                {item.originalFilename}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <span className="tabular-nums">{formatFileSize(item.sizeBytes)}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    item.status === 'uploaded'
                      ? 'font-medium text-[var(--color-success)]'
                      : item.status === 'failed'
                        ? 'font-medium text-[var(--color-danger)]'
                        : undefined
                  }
                >
                  {item.status === 'uploading'
                    ? item.progressPercent !== null
                      ? `${item.progressPercent}%`
                      : 'Uploading…'
                    : STATUS_LABEL[item.status]}
                </span>
              </div>
              {item.status === 'uploading' && (
                <TransferProgressBar
                  compact
                  label={`Upload progress for ${item.originalFilename}`}
                  valuePercent={item.progressPercent}
                  className="mt-1.5"
                />
              )}
              {item.errorMessage && (
                <p role="alert" className="mt-1 text-xs text-[var(--color-danger)]">
                  {item.errorMessage}
                </p>
              )}
            </div>

            {item.status !== 'uploaded' && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRemove(item.clientFileId)}
                aria-label={`Remove ${item.originalFilename}`}
                className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
