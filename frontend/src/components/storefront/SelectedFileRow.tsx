'use client';

import Image from 'next/image';
import { formatFileSize } from '../../lib/orderFormatting';
import type { UploadQueueItem } from '../../lib/uploadQueueState';
import { Button } from '../ui/Button';
import { TransferProgressBar } from '../ui/TransferProgressBar';

export interface SelectedFileRowProps {
  item: UploadQueueItem;
  disabled?: boolean;
  onRemove: (clientFileId: string) => void;
  onRetryFailed?: (() => void) | undefined;
}

const STATUS_LABEL: Record<UploadQueueItem['status'], string> = {
  ready: 'Ready',
  uploading: 'Uploading',
  uploaded: 'Uploaded',
  failed: 'Failed',
};

/** Single queued file row with thumbnail/badge, genuine byte progress, retry, and removal. */
export function SelectedFileRow({
  item,
  disabled = false,
  onRemove,
  onRetryFailed,
}: SelectedFileRowProps) {
  const statusText =
    item.status === 'uploading'
      ? item.progressPercent !== null
        ? `${item.progressPercent}%`
        : 'Uploading…'
      : STATUS_LABEL[item.status];
  const statusClass =
    item.status === 'uploaded'
      ? 'font-medium text-[var(--color-success)]'
      : item.status === 'failed'
        ? 'font-medium text-[var(--color-danger)]'
        : undefined;

  return (
    <li className="flex items-center gap-2.5 px-3 py-2">
      {item.previewUrl ? (
        <Image
          src={item.previewUrl}
          alt=""
          width={36}
          height={36}
          unoptimized
          className="h-9 w-9 shrink-0 rounded border border-[var(--color-border-subtle)] object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-[length:var(--text-micro)] font-semibold text-[var(--color-text-secondary)]"
        >
          {item.isPdf ? 'PDF' : 'IMG'}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-[var(--color-text-primary)]">
          {item.originalFilename}
        </p>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
          <span className="tabular-nums">{formatFileSize(item.sizeBytes)}</span>
          <span aria-hidden="true">·</span>
          <span className={statusClass}>{statusText}</span>
        </div>
        {item.status === 'uploading' && (
          <TransferProgressBar
            compact
            label={`Upload progress for ${item.originalFilename}`}
            valuePercent={item.progressPercent}
            className="mt-1"
          />
        )}
        {item.errorMessage && (
          <p role="alert" className="mt-1 text-xs text-[var(--color-danger)]">
            {item.errorMessage}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {item.status === 'failed' && onRetryFailed && (
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={onRetryFailed}
            aria-label={`Retry ${item.originalFilename}`}
            className="min-w-11"
          >
            Retry
          </Button>
        )}
        {item.status !== 'uploaded' && (
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => onRemove(item.clientFileId)}
            aria-label={`Remove ${item.originalFilename}`}
            className="min-w-11"
          >
            Remove
          </Button>
        )}
      </div>
    </li>
  );
}
