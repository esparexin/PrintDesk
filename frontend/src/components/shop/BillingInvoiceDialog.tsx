'use client';

import { useEffect, useId, useRef } from 'react';
import type { BillingInvoiceDto } from '@printdesk/contracts';
import { formatDisplayTimestamp, formatInrFromMinor } from '../../lib/formatting';
import {
  formatBillingCycleLabel,
  formatInvoiceValidityWindow,
  getInvoiceStatusTone,
} from '../../lib/billingFormatting';
import { Button } from '../ui/Button';
import { StatusBadge } from '../ui/StatusBadge';

export interface BillingInvoiceDialogProps {
  invoice: BillingInvoiceDto | null;
  onClose: () => void;
}

/** Accessible native modal dialog displaying subscription invoice and payment receipt details. */
export function BillingInvoiceDialog({ invoice, onClose }: BillingInvoiceDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (invoice) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!dialog.open) dialog.showModal();
      return;
    }
    if (dialog.open) dialog.close();
    openerRef.current?.focus();
    openerRef.current = null;
  }, [invoice]);

  const rows: Array<[string, string]> = invoice
    ? [
        ['Invoice Number', invoice.invoiceNumber],
        ['Receipt Number', invoice.receiptNumber ?? 'Pending payment'],
        ['Owner Account', invoice.ownerEmail],
        ['Shop', invoice.shopName ?? '—'],
        ['Plan & Cycle', `${invoice.planName} · ${formatBillingCycleLabel(invoice.billingCycle)}`],
        ['Amount', formatInrFromMinor(invoice.amountMinor)],
        ['Payment Method', invoice.method === 'RAZORPAY' ? 'Razorpay Online' : 'Manual Offline'],
        ['Issued', formatDisplayTimestamp(invoice.issuedAt)],
        ['Paid At', formatDisplayTimestamp(invoice.paidAt)],
        ['Subscription Period', formatInvoiceValidityWindow(invoice)],
      ]
    : [];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(100%-2rem,32rem)] max-h-[85dvh] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-5 text-[var(--color-text-primary)] shadow-[var(--shadow-md)] sm:p-6"
    >
      {invoice && (
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3">
            <div>
              <h2 id={titleId} className="text-base font-semibold">
                {invoice.receiptNumber ? 'Payment Receipt & Invoice' : 'Subscription Invoice'}
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)]">
                PrintDesk · Subscription Billing Record
              </p>
            </div>
            <StatusBadge tone={getInvoiceStatusTone(invoice.status)}>{invoice.status}</StatusBadge>
          </div>
          <dl className="grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
            {rows.map(([label, val]) => (
              <div key={label} className="flex flex-col gap-0.5">
                <dt className="text-xs text-[var(--color-text-secondary)]">{label}</dt>
                <dd className="font-medium break-words text-[var(--color-text-primary)]">{val}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--color-border-subtle)] pt-3">
            <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
              Print receipt
            </Button>
            <Button type="button" variant="primary" size="sm" autoFocus onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
