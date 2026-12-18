'use client';

import { useId, type FormEvent, type ReactNode } from 'react';
import { useNativeModalDialog } from '../../hooks/useNativeModalDialog';
import { Button } from '../ui/Button';
import { StatusBanner } from '../ui/StatusBanner';

export interface AdminFormModalProps {
  open: boolean;
  title: string;
  subtitle?: string | undefined;
  busy: boolean;
  error?: string | null | undefined;
  submitLabel: string;
  submitDisabled?: boolean | undefined;
  widthClass?: string | undefined;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  children: ReactNode;
}

/** Shared native modal form shell reusing Studio Paper surface tokens and keyboard escape handling. */
export function AdminFormModal({
  open,
  title,
  subtitle,
  busy,
  error = null,
  submitLabel,
  submitDisabled = false,
  widthClass = 'w-[min(100%-2rem,28rem)]',
  onClose,
  onSubmit,
  children,
}: AdminFormModalProps) {
  const dialogRef = useNativeModalDialog(open);
  const titleId = useId();

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (!busy && e.target === dialogRef.current) onClose();
      }}
      className={`m-auto ${widthClass} max-h-[85dvh] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-5 text-[var(--color-text-primary)] shadow-[var(--shadow-md)] sm:p-6`}
    >
      {open && (
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-3">
          <div>
            <h3 id={titleId} className="text-base font-semibold">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{subtitle}</p>
            )}
          </div>
          {error && <StatusBanner tone="error" message={error} />}
          {children}
          <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={busy || submitDisabled}>
              {busy ? 'Saving...' : submitLabel}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
