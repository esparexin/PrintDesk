'use client';

import Image from 'next/image';
import { useId } from 'react';
import {
  isDirectBrowserPreviewSupported,
  type DownloadAuthorizationActor,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import { useProtectedFilePreview } from '../../hooks/useProtectedFilePreview';
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { OrderFileActions } from './OrderFileActions';

export interface ProtectedDocumentPreviewDialogProps {
  shopId: string;
  orderId: string;
  order?:
    | Pick<OperatorOrderDetailDto, 'downloadAuthorized' | 'expiresAt' | 'storageCleanupStatus'>
    | undefined;
  file: OperatorOrderFileDto | null;
  expired: boolean;
  nowMs?: number | undefined;
  downloadActor?: DownloadAuthorizationActor | undefined;
  getFileDownloadUrl?: ((fileId: string) => string) | undefined;
  onEditFile?: ((file: OperatorOrderFileDto) => void) | undefined;
  onClose: () => void;
}

/** In-memory protected document/image preview dialog with SSOT file actions and drag/context guards. */
export function ProtectedDocumentPreviewDialog({
  shopId,
  orderId,
  order,
  file,
  expired,
  nowMs,
  downloadActor,
  getFileDownloadUrl,
  onEditFile,
  onClose,
}: ProtectedDocumentPreviewDialogProps) {
  const titleId = useId();
  const { dialogRef, canPreview, objectUrl, errorMsg, printing, printError, triggerPrint } =
    useProtectedFilePreview({
      shopId,
      orderId,
      order,
      file,
      expired,
      nowMs,
      downloadActor,
    });

  const cleanedUp = order?.storageCleanupStatus === 'VERIFIED';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => (e.preventDefault(), onClose())}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(100%-2rem,56rem)] max-h-[88dvh] overflow-y-auto overscroll-contain rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 text-[var(--color-text-primary)] shadow-[var(--shadow-md)] sm:p-5"
    >
      {file && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-2.5">
            <h2 id={titleId} className="min-w-0 flex-1 truncate text-sm font-semibold">
              {file.originalFilename}
            </h2>
            <div className="flex shrink-0 items-center gap-1.5">
              <OrderFileActions
                order={order}
                file={file}
                expired={expired}
                nowMs={nowMs}
                downloadActor={downloadActor}
                layout="modal"
                printing={printing}
                printDisabled={!objectUrl}
                getFileDownloadUrl={getFileDownloadUrl}
                onEdit={onEditFile}
                onPrint={() => void triggerPrint()}
              />
              <Button type="button" variant="secondary" size="sm" autoFocus onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
          {printError && <StatusBanner tone="error" message={printError} />}
          <div
            onContextMenu={(e) => e.preventDefault()}
            className="flex min-h-[240px] items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2 select-none"
          >
            {expired || cleanedUp ? (
              <StatusBanner
                tone="error"
                message="Order expired. Temporary files are no longer accessible."
              />
            ) : !isDirectBrowserPreviewSupported(file.mimeType) ? (
              <StatusBanner
                tone="info"
                message={`${file.extension.toUpperCase()} preview is not natively supported by this browser.`}
              />
            ) : !canPreview ? (
              <StatusBanner
                tone="error"
                message="File access is unavailable because verification or shop authorization changed."
              />
            ) : errorMsg ? (
              <StatusBanner tone="error" message={errorMsg} />
            ) : !objectUrl ? (
              <LoadingState message="Loading preview…" />
            ) : file.mimeType === 'application/pdf' ? (
              <iframe
                src={`${objectUrl}#toolbar=0&navpanes=0`}
                referrerPolicy="no-referrer"
                title={`Preview for ${file.originalFilename}`}
                className="h-[64dvh] min-h-[360px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)]"
              />
            ) : (
              <Image
                src={objectUrl}
                alt={file.originalFilename}
                width={800}
                height={800}
                unoptimized
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="h-auto max-h-[64dvh] w-auto max-w-full select-none object-contain"
              />
            )}
          </div>
          {canPreview && !expired && !cleanedUp && !errorMsg && (
            <p className="text-[length:var(--text-micro)] leading-relaxed text-[var(--color-text-secondary)]">
              Confidential customer file for print fulfillment only. Browsers cannot block
              screenshots, screen recording, external cameras, native viewer controls on all
              engines, or virtual PDF printers; unauthorized copying or retention is prohibited.
            </p>
          )}
        </div>
      )}
    </dialog>
  );
}
