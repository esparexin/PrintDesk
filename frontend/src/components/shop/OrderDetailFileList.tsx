'use client';

import {
  type DownloadAuthorizationActor,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import * as os from '../../lib/operatorOrderState';
import { CheckboxField } from '../ui/CheckboxField';
import { FileMetaSummary } from '../ui/FileMetaSummary';
import { OrderFileActions } from './OrderFileActions';

export interface OrderDetailFileListProps {
  order?:
    | Pick<OperatorOrderDetailDto, 'downloadAuthorized' | 'expiresAt' | 'storageCleanupStatus'>
    | undefined;
  files: readonly OperatorOrderFileDto[];
  selectedFileIds: readonly string[];
  expired: boolean;
  nowMs?: number | undefined;
  downloadActor?: DownloadAuthorizationActor | undefined;
  printingFileId?: string | null | undefined;
  getFileStreamUrl?: ((fileId: string) => string) | undefined;
  getFileDownloadUrl?: ((fileId: string) => string) | undefined;
  onEditFile?: ((file: OperatorOrderFileDto) => void) | undefined;
  onPrintFile?: ((file: OperatorOrderFileDto) => void) | undefined;
  onOpenFile?: ((file: OperatorOrderFileDto) => void) | undefined;
  onToggleFile: (fileId: string) => void;
  onToggleAllFiles: () => void;
}

/** Displays order files with duplicate-safe asset keys, scan gating, and on-demand SSOT file actions. */
export function OrderDetailFileList({
  order,
  files,
  selectedFileIds,
  expired,
  nowMs,
  downloadActor,
  printingFileId,
  getFileDownloadUrl,
  onEditFile,
  onPrintFile,
  onOpenFile,
  onToggleFile,
  onToggleAllFiles,
}: OrderDetailFileListProps) {
  const eligibleCount = files.filter((f) => os.isFileEligibleForSelection(f, expired)).length;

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
            className="min-h-11 cursor-pointer px-1 font-medium text-[var(--color-accent)] underline underline-offset-2 sm:min-h-0"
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
                <span
                  aria-hidden="true"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-[length:var(--text-micro)] font-semibold text-[var(--color-text-secondary)]"
                >
                  {file.extension.toUpperCase()}
                </span>
                <FileMetaSummary
                  filename={file.originalFilename}
                  sizeBytes={file.sizeBytes}
                  statusLabel={os.describeOperatorFileState(file, expired)}
                  statusToneClassName={scanTone}
                />
              </div>
              <OrderFileActions
                order={order}
                file={file}
                expired={expired}
                nowMs={nowMs}
                downloadActor={downloadActor}
                layout="row"
                printing={printingFileId === file.id}
                getFileDownloadUrl={getFileDownloadUrl}
                onEdit={onEditFile}
                onPrint={onPrintFile}
                onOpen={onOpenFile}
                className="pl-9 sm:shrink-0 sm:pl-0"
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
