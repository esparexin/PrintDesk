'use client';

import { useRef, useState, type FormEvent } from 'react';
import type {
  AdminUpdateOwnerSubscriptionInput,
  OwnerSubscriptionDto,
  SubscriptionPlanDto,
} from '@printdesk/contracts';
import {
  buildSubscriptionSelectFields,
  validateOwnerSubscriptionInput,
  type SubscriptionFormState,
} from '../../lib/adminFormatting';
import { formatDisplayTimestamp, formatInrFromMinor } from '../../lib/formatting';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';
import { SelectField } from '../ui/SelectField';

export interface AdminSubscriptionEditorProps {
  subscription: OwnerSubscriptionDto;
  publishedPlans: readonly SubscriptionPlanDto[];
  busy: boolean;
  onSave: (ownerUserId: string, input: AdminUpdateOwnerSubscriptionInput) => Promise<boolean>;
  onClose: () => void;
}

/** Super Admin editor for configuring an owner's plan, billing status, expiry, and staff quota. */
export function AdminSubscriptionEditor({
  subscription,
  publishedPlans,
  busy,
  onSave,
  onClose,
}: AdminSubscriptionEditorProps) {
  const [form, setForm] = useState<SubscriptionFormState>({
    planId: '',
    status: subscription.status,
    cycle: subscription.billingCycle,
    maxStaff: String(subscription.maxStaffPerOwner),
    extendDays: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const staffRef = useRef<HTMLInputElement>(null);
  const extendRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = validateOwnerSubscriptionInput({
      planId: form.planId,
      status: form.status,
      billingCycle: form.cycle,
      maxStaff: form.maxStaff,
      extendDays: form.extendDays,
    });
    if (!res.success) {
      setErrors(res.fieldErrors);
      if (res.fieldErrors['maxStaffPerOwner']) staffRef.current?.focus();
      else if (res.fieldErrors['extendDays']) extendRef.current?.focus();
      return;
    }
    if (await onSave(subscription.ownerUserId, res.data)) onClose();
  }

  const updateField = (key: 'maxStaff' | 'extendDays', errKey: string, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setErrors((prev) => (prev[errKey] ? { ...prev, [errKey]: '' } : prev));
  };

  return (
    <Panel>
      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
              Manage owner subscription ({subscription.ownerUserId})
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Current: {subscription.planName} · {formatInrFromMinor(subscription.lockedPriceMinor)}{' '}
              · Ends{' '}
              {formatDisplayTimestamp(subscription.currentPeriodEnd ?? subscription.trialEndsAt)}
            </p>
          </div>
          <Button variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            Close
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {buildSubscriptionSelectFields(form, publishedPlans, setForm).map((s) => (
            <SelectField
              key={s.id}
              id={s.id}
              label={s.label}
              value={s.value}
              disabled={busy}
              options={s.options}
              onChange={(e) => s.onChange(e.target.value)}
            />
          ))}
          <FormField
            ref={staffRef}
            id="sub-max-staff"
            label="Max staff per owner"
            inputMode="numeric"
            value={form.maxStaff}
            disabled={busy}
            error={errors['maxStaffPerOwner'] || null}
            onChange={(e) => updateField('maxStaff', 'maxStaffPerOwner', e.target.value)}
          />
          <FormField
            ref={extendRef}
            id="sub-extend-days"
            label="Extend period (days)"
            inputMode="numeric"
            placeholder="Optional (1-365)"
            value={form.extendDays}
            disabled={busy}
            error={errors['extendDays'] || null}
            onChange={(e) => updateField('extendDays', 'extendDays', e.target.value)}
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving...' : 'Save subscription changes'}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
