'use client';

import { useId, type ReactNode } from 'react';
import { useNativeModalDialog } from '../../hooks/useNativeModalDialog';
import { Button } from './Button';
import { StatusBanner } from './StatusBanner';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmTone?: 'danger' | 'primary';
  busy?: boolean;
  confirmDisabled?: boolean;
  error?: string | null | undefined;
  children?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Accessible native modal confirmation dialog with Escape, backdrop click, and focus restoration.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  confirmTone = 'danger',
  busy = false,
  confirmDisabled = false,
  error = null,
  children,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const dialogRef = useNativeModalDialog(open);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) {
          onClose();
        }
      }}
      onClick={(event) => {
        if (!busy && event.target === dialogRef.current) {
          onClose();
        }
      }}
      className="m-auto w-[min(100%-2rem,28rem)] max-h-[85dvh] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-5 text-[var(--color-text-primary)] shadow-[var(--shadow-md)] sm:p-6"
    >
      <h3 id={titleId} className="text-lg font-semibold text-[var(--color-text-primary)]">
        {title}
      </h3>
      <p id={descriptionId} className="mt-2 text-sm text-[var(--color-text-secondary)]">
        {description}
      </p>
      {error && (
        <div className="mt-3">
          <StatusBanner tone="error" message={error} />
        </div>
      )}
      {children && <div className="mt-4">{children}</div>}
      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end sm:gap-3">
        <Button variant="secondary" disabled={busy} onClick={onClose} className="w-full sm:w-auto">
          {cancelLabel}
        </Button>
        <Button
          variant={confirmTone}
          disabled={busy || confirmDisabled}
          onClick={onConfirm}
          className="w-full sm:w-auto"
        >
          {busy ? 'Working...' : confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
