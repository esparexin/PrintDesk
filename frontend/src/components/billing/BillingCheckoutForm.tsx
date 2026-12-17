'use client';

import { useState } from 'react';
import {
  resolvePlanCyclePriceMinor,
  type PaidBillingCycle,
  type SubmitOfflinePaymentInput,
  type SubscriptionPlanDto,
} from '@printdesk/contracts';
import { BILLING_CYCLE_OPTIONS } from '../../lib/billingFormatting';
import { formatInrFromMinor } from '../../lib/formatting';
import { Button } from '../ui/Button';
import { RadioGroupField } from '../ui/RadioGroupField';
import { BillingOfflinePaymentForm } from './BillingOfflinePaymentForm';

export interface BillingCheckoutFormProps {
  plans: SubscriptionPlanDto[];
  razorpayEnabled: boolean;
  busy: boolean;
  serverFieldErrors?: Record<string, string> | undefined;
  onPayRazorpay: (planId: string, cycle: PaidBillingCycle) => Promise<boolean>;
  onSubmitOffline: (input: SubmitOfflinePaymentInput) => Promise<boolean>;
}

/** Plan selection, Monthly/Yearly cycle picker, Razorpay checkout CTA, and manual offline submission. */
export function BillingCheckoutForm({
  plans,
  razorpayEnabled,
  busy,
  serverFieldErrors,
  onPayRazorpay,
  onSubmitOffline,
}: BillingCheckoutFormProps) {
  const [selectedPlanId, setSelectedPlanId] = useState(plans[0]?.id ?? '');
  const [cycle, setCycle] = useState<PaidBillingCycle>('MONTHLY');

  const activePlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null;
  if (!activePlan) {
    return (
      <p className="text-sm text-[var(--color-text-secondary)]">
        No published subscription plans are currently available. Contact PrintDesk support.
      </p>
    );
  }

  const priceLabel = formatInrFromMinor(resolvePlanCyclePriceMinor(activePlan, cycle));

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
      <BillingOfflinePaymentForm
        planId={activePlan.id}
        cycle={cycle}
        priceLabel={priceLabel}
        busy={busy}
        serverFieldErrors={serverFieldErrors}
        onSubmitOffline={onSubmitOffline}
      />
    </div>
  );
}
