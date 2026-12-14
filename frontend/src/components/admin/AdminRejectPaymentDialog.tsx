'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { BillingPaymentDto } from '@printdesk/contracts';
import { formatInrFromMinor } from '../../lib/adminFormatting';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';

export interface AdminRejectPaymentDialogProps {
  payment: BillingPaymentDto | null;
  busy: boolean;
  onConfirm: (paymentId: string, reason: string) => Promise<boolean>;
  onClose: () => void;
}

/** Accessible native modal prompting Super Admin for a clear rejection reason on an offline payment. */
export function AdminRejectPaymentDialog({
  payment,
  busy,
  onConfirm,
  onClose,
}: AdminRejectPaymentDialogProps) {
  const [reason, setReason] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (payment) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [payment]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!payment) return;
    const ok = await onConfirm(payment.id, reason);
    if (ok) {
      setReason('');
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) {
          setReason('');
          onClose();
        }
      }}
      onClick={(e) => {
        if (!busy && e.target === dialogRef.current) {
          setReason('');
          onClose();
        }
      }}
      className="m-auto w-[min(100%-2rem,28rem)] rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-5 text-[var(--color-text-primary)] shadow-[var(--shadow-md)]"
    >
      {payment && (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
          <h3 id={titleId} className="text-base font-semibold">
            Reject offline payment?
          </h3>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {payment.ownerEmail} · {formatInrFromMinor(payment.amountMinor)} · Ref:{' '}
            {payment.referenceNumber ?? '—'}
          </p>
          <FormField
            id="reject-payment-reason"
            label="Rejection reason"
            placeholder="e.g. UTR reference could not be verified"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            minLength={3}
            maxLength={240}
            required
            autoFocus
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => {
                setReason('');
                onClose();
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="sm" disabled={busy}>
              {busy ? 'Rejecting...' : 'Reject payment'}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
