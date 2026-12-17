'use client';

import { useRef, useState, type FormEvent } from 'react';
import {
  SubmitOfflinePaymentSchema,
  type OfflinePaymentMode,
  type PaidBillingCycle,
  type SubmitOfflinePaymentInput,
} from '@printdesk/contracts';
import { OFFLINE_PAYMENT_MODE_OPTIONS } from '../../lib/billingFormatting';
import { validateWithSchema } from '../../lib/validation';
import { Button } from '../ui/Button';
import { DisclosureSection } from '../ui/DisclosureSection';
import { FormField } from '../ui/FormField';
import { SelectField } from '../ui/SelectField';

export interface BillingOfflinePaymentFormProps {
  planId: string;
  cycle: PaidBillingCycle;
  priceLabel: string;
  busy: boolean;
  defaultOpen?: boolean | undefined;
  serverFieldErrors?: Record<string, string> | undefined;
  onSubmitOffline: (input: SubmitOfflinePaymentInput) => Promise<boolean>;
}

/** Manual offline payment disclosure form with shared SubmitOfflinePaymentSchema validation. */
export function BillingOfflinePaymentForm({
  planId,
  cycle,
  priceLabel,
  busy,
  defaultOpen = false,
  serverFieldErrors,
  onSubmitOffline,
}: BillingOfflinePaymentFormProps) {
  const [offlineMode, setOfflineMode] = useState<OfflinePaymentMode>('UPI');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const referenceRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const raw = {
      planId,
      billingCycle: cycle,
      offlineMode,
      referenceNumber,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };
    const checked = validateWithSchema(SubmitOfflinePaymentSchema, raw);
    if (!checked.success) {
      setFieldErrors(checked.fieldErrors);
      (checked.fieldErrors['referenceNumber'] ? referenceRef : notesRef).current?.focus();
      return;
    }
    setFieldErrors({});
    if (await onSubmitOffline(checked.data)) {
      setReferenceNumber('');
      setNotes('');
    }
  };

  return (
    <DisclosureSection
      title="Submit manual offline payment (UPI / Bank Transfer / Cash)"
      variant="nested"
      defaultOpen={
        defaultOpen || Boolean(serverFieldErrors && Object.keys(serverFieldErrors).length > 0)
      }
    >
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3 p-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            id="offline-payment-mode"
            label="Payment method"
            value={offlineMode}
            onChange={(e) => setOfflineMode(e.target.value as OfflinePaymentMode)}
            options={OFFLINE_PAYMENT_MODE_OPTIONS}
          />
          <FormField
            ref={referenceRef}
            id="offline-reference-number"
            label="Transaction / UTR / Receipt reference"
            placeholder="e.g. UTR412890123456"
            value={referenceNumber}
            onChange={(e) => {
              setReferenceNumber(e.target.value);
              setFieldErrors((prev) => ({ ...prev, referenceNumber: '' }));
            }}
            error={fieldErrors['referenceNumber'] || serverFieldErrors?.['referenceNumber'] || null}
            maxLength={80}
            required
          />
        </div>
        <FormField
          ref={notesRef}
          id="offline-notes"
          label="Payment notes (optional)"
          placeholder="Bank name, sender name, or transfer date"
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setFieldErrors((prev) => ({ ...prev, notes: '' }));
          }}
          error={fieldErrors['notes'] || serverFieldErrors?.['notes'] || null}
          maxLength={240}
        />
        <div>
          <Button type="submit" variant="secondary" size="sm" disabled={busy}>
            Submit {priceLabel} for verification
          </Button>
        </div>
      </form>
    </DisclosureSection>
  );
}
