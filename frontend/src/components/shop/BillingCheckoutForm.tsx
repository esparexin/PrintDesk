'use client';

import { useState, type FormEvent } from 'react';
import {
  resolvePlanCyclePriceMinor,
  type OfflinePaymentMode,
  type PaidBillingCycle,
  type SubmitOfflinePaymentInput,
  type SubscriptionPlanDto,
} from '@printdesk/contracts';
import { formatInrFromMinor } from '../../lib/adminFormatting';
import { BILLING_CYCLE_OPTIONS, OFFLINE_PAYMENT_MODE_OPTIONS } from '../../lib/billingFormatting';
import { Button } from '../ui/Button';
import { DisclosureSection } from '../ui/DisclosureSection';
import { FormField } from '../ui/FormField';
import { RadioGroupField } from '../ui/RadioGroupField';
import { SelectField } from '../ui/SelectField';

export interface BillingCheckoutFormProps {
  plans: SubscriptionPlanDto[];
  razorpayEnabled: boolean;
  busy: boolean;
  onPayRazorpay: (planId: string, cycle: PaidBillingCycle) => Promise<boolean>;
  onSubmitOffline: (input: SubmitOfflinePaymentInput) => Promise<boolean>;
}

/** Plan selection, Monthly/Yearly cycle picker, Razorpay checkout CTA, and manual offline submission. */
export function BillingCheckoutForm({
  plans,
  razorpayEnabled,
  busy,
  onPayRazorpay,
  onSubmitOffline,
}: BillingCheckoutFormProps) {
  const [selectedPlanId, setSelectedPlanId] = useState(plans[0]?.id ?? '');
  const [cycle, setCycle] = useState<PaidBillingCycle>('MONTHLY');
  const [offlineMode, setOfflineMode] = useState<OfflinePaymentMode>('UPI');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');

  const activePlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null;
  if (!activePlan) {
    return (
      <p className="text-sm text-[var(--color-text-secondary)]">
        No published subscription plans are currently available. Contact PrintDesk support.
      </p>
    );
  }

  const priceLabel = formatInrFromMinor(resolvePlanCyclePriceMinor(activePlan, cycle));
  const handleOfflineSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await onSubmitOffline({
      planId: activePlan.id,
      billingCycle: cycle,
      offlineMode,
      referenceNumber,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    if (ok) {
      setReferenceNumber('');
      setNotes('');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <RadioGroupField
        legend="Billing cycle"
        name="billing-cycle"
        value={cycle}
        onChange={setCycle}
        options={BILLING_CYCLE_OPTIONS}
      />
      <RadioGroupField
        legend="Select plan"
        name="billing-plan"
        value={activePlan.id}
        onChange={setSelectedPlanId}
        options={plans.map((plan) => ({
          value: plan.id,
          label: plan.name,
          trailing: (
            <span className="text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
              {formatInrFromMinor(resolvePlanCyclePriceMinor(plan, cycle))}
            </span>
          ),
          description: `Up to ${plan.maxStaffPerOwner} staff · ${plan.description || 'Standard PrintDesk access'}`,
        }))}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="primary"
          disabled={busy || !razorpayEnabled}
          onClick={() => void onPayRazorpay(activePlan.id, cycle)}
        >
          {busy ? 'Processing payment...' : `Pay ${priceLabel} with Razorpay`}
        </Button>
        {!razorpayEnabled && (
          <span className="text-xs text-[var(--color-text-secondary)]">
            Online Razorpay checkout is not configured yet; submit a manual offline payment below.
          </span>
        )}
      </div>
      <DisclosureSection
        title="Submit manual offline payment (UPI / Bank Transfer / Cash)"
        variant="nested"
      >
        <form onSubmit={(e) => void handleOfflineSubmit(e)} className="flex flex-col gap-3 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectField
              id="offline-payment-mode"
              label="Payment method"
              value={offlineMode}
              onChange={(e) => setOfflineMode(e.target.value as OfflinePaymentMode)}
              options={OFFLINE_PAYMENT_MODE_OPTIONS}
            />
            <FormField
              id="offline-reference-number"
              label="Transaction / UTR / Receipt reference"
              placeholder="e.g. UTR412890123456"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              minLength={3}
              maxLength={80}
              required
            />
          </div>
          <FormField
            id="offline-notes"
            label="Payment notes (optional)"
            placeholder="Bank name, sender name, or transfer date"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={240}
          />
          <div>
            <Button type="submit" variant="secondary" size="sm" disabled={busy}>
              Submit {priceLabel} for verification
            </Button>
          </div>
        </form>
      </DisclosureSection>
    </div>
  );
}
