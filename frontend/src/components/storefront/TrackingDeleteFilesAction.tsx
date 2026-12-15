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
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="danger" disabled={busy} onClick={() => setOpen(true)}>
          {busy ? 'Deleting files…' : 'Delete uploaded files now'}
        </Button>
      </div>
      {errorMessage && (
        <p className="text-xs font-medium text-[var(--color-danger)]">{errorMessage}</p>
      )}
      <ConfirmDialog
        open={open}
        title="Delete uploaded files now?"
        description="Print shops will immediately lose access to view, edit, download, or print these files, and copies already downloaded or printed on shop devices cannot be removed remotely."
        confirmLabel="Delete files now"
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
