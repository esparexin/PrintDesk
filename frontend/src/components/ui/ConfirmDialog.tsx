'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmTone?: 'danger' | 'primary';
  busy?: boolean;
  confirmDisabled?: boolean;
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
  children,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!dialog.open) {
        dialog.showModal();
      }
      return;
    }
    if (dialog.open) {
      dialog.close();
    }
    openerRef.current?.focus();
    openerRef.current = null;
  }, [open]);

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
