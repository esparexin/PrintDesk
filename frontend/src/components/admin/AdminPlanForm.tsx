'use client';

import { useRef, useState, type FormEvent } from 'react';
import type {
  CreateSubscriptionPlanInput,
  SubscriptionPlanDto,
  UpdateSubscriptionPlanInput,
} from '@printdesk/contracts';
import { PLAN_FORM_FIELDS, toRupeesInput, validateAdminPlanInput } from '../../lib/adminFormatting';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';

export interface AdminPlanFormProps {
  initialPlan: SubscriptionPlanDto | null;
  busy: boolean;
  onCreate: (input: CreateSubscriptionPlanInput) => Promise<boolean>;
  onUpdate: (planId: string, input: UpdateSubscriptionPlanInput) => Promise<boolean>;
  onCancel: () => void;
}

/** Accessible create/edit subscription plan form with Zod validation and invalid-field focus. */
export function AdminPlanForm({
  initialPlan,
  busy,
  onCreate,
  onUpdate,
  onCancel,
}: AdminPlanFormProps) {
  const isEditing = initialPlan !== null;
  const [form, setForm] = useState({
    code: initialPlan?.code ?? '',
    name: initialPlan?.name ?? '',
    description: initialPlan?.description ?? '',
    monthly: initialPlan ? toRupeesInput(initialPlan.monthlyPriceMinor) : '',
    yearly: initialPlan ? toRupeesInput(initialPlan.yearlyPriceMinor) : '',
    maxStaff: String(initialPlan?.maxStaffPerOwner ?? 2),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fieldRefs = useRef<Record<string, HTMLInputElement | null>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = validateAdminPlanInput(isEditing, form);
    if (!res.success) {
      setErrors(res.fieldErrors);
      const firstErr = PLAN_FORM_FIELDS.find((f) => Boolean(res.fieldErrors[f.errKey]));
      if (firstErr) fieldRefs.current[firstErr.errKey]?.focus();
      return;
    }
    const ok = isEditing
      ? await onUpdate(initialPlan.id, res.data as UpdateSubscriptionPlanInput)
      : await onCreate(res.data as CreateSubscriptionPlanInput);
    if (ok) onCancel();
  }

  return (
    <Panel>
      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-4 border-0 p-0">
          <legend className="text-base font-semibold text-[var(--color-text-primary)]">
            {isEditing ? `Edit plan: ${initialPlan.name}` : 'Create subscription plan'}
          </legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {PLAN_FORM_FIELDS.map((f) => (
              <FormField
                key={f.id}
                ref={(el) => {
                  fieldRefs.current[f.errKey] = el;
                }}
                id={f.id}
                label={f.label}
                hint={f.hint}
                inputMode={f.inputMode}
                value={form[f.formKey]}
                disabled={busy || (isEditing && f.formKey === 'code')}
                error={errors[f.errKey] || null}
                onChange={(e) => {
                  const value = e.target.value;
                  setForm((prev) => ({ ...prev, [f.formKey]: value }));
                  setErrors((prev) => (prev[f.errKey] ? { ...prev, [f.errKey]: '' } : prev));
                }}
                required={f.required}
              />
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving...' : isEditing ? 'Save plan changes' : 'Create draft plan'}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
