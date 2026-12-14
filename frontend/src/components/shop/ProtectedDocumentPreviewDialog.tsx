'use client';

import Image from 'next/image';
import { useId } from 'react';
import type { OperatorOrderFileDto } from '@printdesk/contracts';
import { useProtectedFilePreview } from '../../hooks/useProtectedFilePreview';
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';

export interface ProtectedDocumentPreviewDialogProps {
  shopId: string;
  orderId: string;
  file: OperatorOrderFileDto | null;
  expired: boolean;
  onClose: () => void;
}

/** In-memory protected document/image preview dialog with native print and drag/context-menu guards. */
export function ProtectedDocumentPreviewDialog({
  shopId,
  orderId,
  file,
  expired,
  onClose,
}: ProtectedDocumentPreviewDialogProps) {
  const titleId = useId();
  const {
    dialogRef,
    canPreview,
    canPrint,
    objectUrl,
    errorMsg,
    printing,
    printError,
    triggerPrint,
  } = useProtectedFilePreview(shopId, orderId, file, expired);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => (e.preventDefault(), onClose())}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(100%-2rem,56rem)] max-h-[88dvh] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 text-[var(--color-text-primary)] shadow-[var(--shadow-md)] sm:p-5"
    >
      {file && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-2.5">
            <h2 id={titleId} className="min-w-0 truncate text-sm font-semibold">
              {file.originalFilename}
            </h2>
            <div className="flex shrink-0 items-center gap-2">
              {canPrint && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={printing || !objectUrl}
                  onClick={() => void triggerPrint()}
                >
                  {printing ? 'Preparing print…' : 'Print'}
                </Button>
              )}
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
            {expired ? (
              <StatusBanner
                tone="error"
                message="Order expired. Temporary files are no longer accessible."
              />
            ) : !canPreview ? (
              <StatusBanner
                tone="info"
                message={`${file.extension.toUpperCase()} preview is not natively supported by this browser.`}
              />
            ) : errorMsg ? (
              <StatusBanner tone="error" message={errorMsg} />
            ) : !objectUrl ? (
              <LoadingState message="Loading preview…" />
            ) : file.mimeType === 'application/pdf' ? (
              <iframe
                src={`${objectUrl}#toolbar=0&navpanes=0`}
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
        </div>
      )}
    </dialog>
  );
}
