'use client';

import { useState } from 'react';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';

export interface TrackingDeleteFilesActionProps {
  busy: boolean;
  errorMessage?: string | null;
  onDeleteFiles: () => Promise<boolean> | void;
}

/** Customer pre-expiry erasure button with confirmation modal for tracked orders. */
export function TrackingDeleteFilesAction({
  busy,
  errorMessage = null,
  onDeleteFiles,
}: TrackingDeleteFilesActionProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex w-full flex-col gap-1.5 sm:w-auto">
      <Button
        type="button"
        variant="danger"
        disabled={busy}
        onClick={() => setOpen(true)}
        className="w-full sm:w-auto"
      >
        {busy ? 'Deleting…' : 'Delete my files'}
      </Button>
      {errorMessage && (
        <p className="text-xs font-medium text-[var(--color-danger)]">{errorMessage}</p>
      )}
      <ConfirmDialog
        open={open}
        title="Delete your files now?"
        description="The print shop will no longer be able to view, edit, download, or print these files from PrintDesk."
        confirmLabel="Delete files"
        confirmTone="danger"
        busy={busy}
        onConfirm={() => {
          void Promise.resolve(onDeleteFiles()).then((ok) => {
            if (ok !== false) setOpen(false);
          });
        }}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
