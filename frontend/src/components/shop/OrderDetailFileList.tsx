'use client';

import Image from 'next/image';
import {
  sanitizeDownloadFilename,
  type DownloadAuthorizationActor,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import * as os from '../../lib/operatorOrderState';
import { isFileEligibleForDownload } from '../../lib/operatorDetailState';
import { canPreviewFileThumbnail } from '../../lib/orderFormatting';
import { Button, buttonClasses } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';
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
  onOpenFile?: ((file: OperatorOrderFileDto) => void) | undefined;
  onToggleFile: (fileId: string) => void;
  onToggleAllFiles: () => void;
}

/** Displays order files with duplicate-safe asset keys, scan gating, and authorized actions. */
export function OrderDetailFileList({
  order,
  files,
  selectedFileIds,
  expired,
  nowMs,
  downloadActor,
  getFileStreamUrl,
  getFileDownloadUrl,
  onOpenFile,
  onToggleFile,
  onToggleAllFiles,
}: OrderDetailFileListProps) {
  const eligibleCount = files.filter((f) => os.isFileEligibleForSelection(f, expired)).length;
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
          const clean = os.isFileEligibleForSelection(file, expired);
          const streamUrl = clean ? getFileStreamUrl(file.id) : null;
          const canDownload =
            order &&
            downloadActor &&
            getFileDownloadUrl &&
            isFileEligibleForDownload(order, file, downloadActor, checkNowMs);
          const downloadUrl = canDownload ? getFileDownloadUrl(file.id) : null;
          const scanTone = os.getOperatorFileScanTone(file, expired);

          return (
            <li
              key={file.assetId}
              className="flex flex-col gap-2 px-3 py-2.5 text-sm sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <CheckboxField
                  label={`Select ${file.originalFilename}`}
                  labelHidden
                  checked={selectedFileIds.includes(file.id)}
                  disabled={!clean}
                  onChange={() => onToggleFile(file.id)}
                />
                {streamUrl && canPreviewFileThumbnail(file.mimeType) ? (
                  <Image
                    src={streamUrl}
                    alt=""
                    width={40}
                    height={40}
                    unoptimized
                    crossOrigin="use-credentials"
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    className="h-10 w-10 shrink-0 select-none rounded border border-[var(--color-border-subtle)] object-cover"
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
                  statusLabel={os.describeOperatorFileState(file, expired)}
                  statusToneClassName={scanTone}
                />
              </div>
              {streamUrl && (
                <div className="flex flex-wrap items-center gap-1.5 pl-9 sm:shrink-0 sm:pl-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Open ${file.originalFilename}`}
                    onClick={() => onOpenFile?.(file)}
                    className="shrink-0"
                  >
                    Open
                  </Button>
                  {downloadUrl && (
                    <a
                      href={downloadUrl}
                      download={sanitizeDownloadFilename(file.originalFilename)}
                      className={buttonClasses('secondary', 'shrink-0', 'sm')}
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
