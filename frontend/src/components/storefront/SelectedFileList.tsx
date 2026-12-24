'use client';

import { FILE_UPLOAD_POLICY } from '@printdesk/contracts';
import {
  ACCEPTED_UPLOAD_INPUT_ATTR,
  formatFileSize,
  formatUploadLimitSize,
} from '../../lib/orderFormatting';
import type { UploadQueueItem } from '../../lib/uploadQueueState';
import { FilePickerButton } from '../ui/FilePickerButton';
import { SelectedFileRow } from './SelectedFileRow';

export interface SelectedFileListProps {
  items: readonly UploadQueueItem[];
  disabled?: boolean;
  onAddFiles?: ((files: File[]) => void) | undefined;
  onRemove: (clientFileId: string) => void;
  onRetryFailed?: (() => void) | undefined;
}

/**
 * Compact scrollable file queue with + add trigger, genuine byte progress, retry, and removal.
 */
export function SelectedFileList({
  items,
  disabled = false,
  onAddFiles,
  onRemove,
  onRetryFailed,
}: SelectedFileListProps) {
  const totalBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0);
  const limitReached = items.length >= FILE_UPLOAD_POLICY.maxFilesPerOrder;
  const maxOrderLabel = formatUploadLimitSize(FILE_UPLOAD_POLICY.maxTotalOrderBytes);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
        <span className="tabular-nums">
          {items.length} / {FILE_UPLOAD_POLICY.maxFilesPerOrder} files ·{' '}
          {formatFileSize(totalBytes)} / {maxOrderLabel}
        </span>
        {onAddFiles && (
          <FilePickerButton
            id="dialog-add-files-trigger"
            label="+"
            ariaLabel="Add more files"
            title="Add more files"
            accept={ACCEPTED_UPLOAD_INPUT_ATTR}
            multiple
            disabled={disabled || limitReached}
            onSelectFiles={onAddFiles}
            className="min-w-11 px-3 text-base font-semibold leading-none"
          />
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] px-3 py-4 text-center text-xs text-[var(--color-text-secondary)]">
          No files selected. Tap + to add PDFs or photos.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
          {items.map((item) => (
            <SelectedFileRow
              key={item.clientFileId}
              item={item}
              disabled={disabled}
              onRemove={onRemove}
              onRetryFailed={onRetryFailed}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
