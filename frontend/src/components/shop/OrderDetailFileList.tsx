'use client';

import Image from 'next/image';
import {
  sanitizeDownloadFilename,
  type DownloadAuthorizationActor,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import {
  describeOperatorFileState,
  isFileEligibleForSelection,
} from '../../lib/operatorOrderState';
import { isFileEligibleForDownload } from '../../lib/operatorDetailState';
import { canPreviewFileThumbnail } from '../../lib/orderFormatting';
import { FileMetaSummary } from '../ui/FileMetaSummary';

export interface OrderDetailFileListProps {
  order?:
    | Pick<OperatorOrderDetailDto, 'downloadAuthorized' | 'expiresAt' | 'storageCleanupStatus'>
    | undefined;
  files: readonly OperatorOrderFileDto[];
  selectedFileIds: readonly string[];
  expired: boolean;
  nowMs?: number | undefined;
  downloadActor?: DownloadAuthorizationActor | undefined;
  getFileStreamUrl: (fileId: string) => string;
  getFileDownloadUrl?: ((fileId: string) => string) | undefined;
  onToggleFile: (fileId: string) => void;
  onToggleAllFiles: () => void;
}

/** Displays order files with duplicate-safe asset keys, scan gating, and authorized stream links. */
export function OrderDetailFileList({
  order,
  files,
  selectedFileIds,
  expired,
  nowMs,
  downloadActor,
  getFileStreamUrl,
  getFileDownloadUrl,
  onToggleFile,
  onToggleAllFiles,
}: OrderDetailFileListProps) {
  const eligibleCount = files.filter((f) => isFileEligibleForSelection(f, expired)).length;
  const checkNowMs = nowMs ?? (order ? Date.parse(order.expiresAt) + (expired ? 1 : -1) : 0);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[var(--color-text-primary)]">
          Files ({files.length}) · {selectedFileIds.length} selected
        </span>
        {eligibleCount > 0 && (
          <button
            type="button"
            onClick={onToggleAllFiles}
            className="cursor-pointer font-medium text-[var(--color-accent)] underline underline-offset-2"
          >
            {selectedFileIds.length === eligibleCount
              ? 'Clear selection'
              : `Select all clean (${eligibleCount})`}
          </button>
        )}
      </div>

      <ul className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)]">
        {files.map((file) => {
          const clean = isFileEligibleForSelection(file, expired);
          const streamUrl = clean ? getFileStreamUrl(file.id) : null;
          const downloadUrl =
            order &&
            downloadActor &&
            getFileDownloadUrl &&
            isFileEligibleForDownload(order, file, downloadActor, checkNowMs)
              ? getFileDownloadUrl(file.id)
              : null;
          const scanTone = clean
            ? 'text-[var(--color-success)]'
            : file.scanStatus === 'INFECTED' || file.scanStatus === 'FAILED' || expired
              ? 'text-[var(--color-danger)]'
              : '';

          return (
            <li key={file.assetId} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <input
                type="checkbox"
                checked={selectedFileIds.includes(file.id)}
                disabled={!clean}
                aria-label={`Select ${file.originalFilename}`}
                onChange={() => onToggleFile(file.id)}
                className="h-5 w-5 shrink-0 accent-[var(--color-accent)] disabled:opacity-40"
              />
              {streamUrl && canPreviewFileThumbnail(file.mimeType) ? (
                <Image
                  src={streamUrl}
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
                  {file.extension.toUpperCase()}
                </span>
              )}
              <FileMetaSummary
                filename={file.originalFilename}
                sizeBytes={file.sizeBytes}
                statusLabel={describeOperatorFileState(file, expired)}
                statusToneClassName={scanTone}
              />
              {streamUrl && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={streamUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-2.5 text-xs font-medium text-[var(--color-accent)] hover:bg-[var(--color-surface-subtle)]"
                  >
                    Open
                  </a>
                  {downloadUrl && (
                    <a
                      href={downloadUrl}
                      download={sanitizeDownloadFilename(file.originalFilename)}
                      className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-2.5 text-xs font-medium text-[var(--color-accent)] hover:bg-[var(--color-surface-subtle)]"
                    >
                      Download
                    </a>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
