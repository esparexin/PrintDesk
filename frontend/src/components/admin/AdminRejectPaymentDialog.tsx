'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { AdminOfflinePaymentDecisionSchema, type BillingPaymentDto } from '@printdesk/contracts';
import { useNativeModalDialog } from '../../hooks/useNativeModalDialog';
import { formatInrFromMinor } from '../../lib/formatting';
import { validateWithSchema } from '../../lib/validation';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { StatusBanner } from '../ui/StatusBanner';

export interface AdminRejectPaymentDialogProps {
  payment: BillingPaymentDto | null;
  busy: boolean;
  error?: string | null | undefined;
  onConfirm: (paymentId: string, reason: string) => Promise<boolean>;
  onClose: () => void;
}

/** Accessible native modal prompting Super Admin for a clear rejection reason on an offline payment. */
export function AdminRejectPaymentDialog({
  payment,
  busy,
  error = null,
  onConfirm,
  onClose,
}: AdminRejectPaymentDialogProps) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const dialogRef = useNativeModalDialog(Boolean(payment));
  const reasonRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  const handleClose = () => {
    setReason('');
    setReasonError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!payment) return;
    const checked = validateWithSchema(AdminOfflinePaymentDecisionSchema, {
      decision: 'REJECT',
      rejectionReason: reason,
    });
    if (!checked.success) {
      setReasonError(checked.fieldErrors['rejectionReason'] ?? checked.message);
      reasonRef.current?.focus();
      return;
    }
    setReasonError(null);
    const ok = await onConfirm(payment.id, checked.data.rejectionReason ?? reason.trim());
    if (ok) handleClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) handleClose();
      }}
      onClick={(e) => {
        if (!busy && e.target === dialogRef.current) handleClose();
      }}
      className="m-auto w-[min(100%-2rem,28rem)] rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-5 text-[var(--color-text-primary)] shadow-[var(--shadow-md)]"
    >
      {payment && (
        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
          <h3 id={titleId} className="text-base font-semibold">
            Reject offline payment?
          </h3>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {payment.ownerEmail} · {formatInrFromMinor(payment.amountMinor)} · Ref:{' '}
            {payment.referenceNumber ?? '—'}
          </p>
          {error && <StatusBanner tone="error" message={error} />}
          <FormField
            ref={reasonRef}
            id="reject-payment-reason"
            label="Rejection reason"
            placeholder="e.g. UTR reference could not be verified"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError(null);
            }}
            error={reasonError}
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
              onClick={handleClose}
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
