import {
  AdminUpdateOwnerSubscriptionSchema,
  BILLING_CYCLES,
  CreateSubscriptionPlanSchema,
  SUBSCRIPTION_STATUSES,
  UpdateSubscriptionPlanSchema,
  type AdminUpdateOwnerSubscriptionInput,
  type BillingCycle,
  type CreateSubscriptionPlanInput,
  type OwnerSubscriptionStatus,
  type PlanStatus,
  type SubscriptionPlanDto,
  type UpdateSubscriptionPlanInput,
} from '@printdesk/contracts';
import type { Dispatch, SetStateAction } from 'react';
import type { AdminActionItem } from '../components/admin/AdminTableCard';
import type { BadgeTone } from '../components/ui/StatusBadge';
import { validateWithSchema, type ValidationResult } from './validation';

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function formatInrFromMinor(minorUnits: number | null): string {
  if (minorUnits === null) return 'Free Trial';
  return INR_FORMATTER.format(minorUnits / 100);
}

export function toRupeesInput(minorUnits: number): string {
  return String(minorUnits / 100);
}

export function parseRupeesToMinor(rawRupees: string): number | null {
  const trimmed = rawRupees.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const minor = Math.round(Number(trimmed) * 100);
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

export function formatAdminTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? '—' : DATE_FORMATTER.format(parsed);
}

export function getSubscriptionTone(status: OwnerSubscriptionStatus): BadgeTone {
  if (status === 'ACTIVE') return 'success';
  if (status === 'TRIAL') return 'info';
  return 'danger';
}

export interface PlanFieldMeta {
  id: string;
  label: string;
  formKey: 'code' | 'name' | 'monthly' | 'yearly' | 'maxStaff' | 'description';
  errKey: string;
  hint?: string;
  inputMode?: 'decimal' | 'numeric';
  required: boolean;
}

export const PLAN_FORM_FIELDS: readonly PlanFieldMeta[] = [
  {
    id: 'plan-code',
    label: 'Plan code',
    formKey: 'code',
    errKey: 'code',
    hint: 'Lowercase slug (e.g. starter-monthly).',
    required: true,
  },
  { id: 'plan-name', label: 'Plan name', formKey: 'name', errKey: 'name', required: true },
  {
    id: 'plan-monthly',
    label: 'Monthly price (INR)',
    formKey: 'monthly',
    errKey: 'monthlyPriceMinor',
    inputMode: 'decimal',
    required: true,
  },
  {
    id: 'plan-yearly',
    label: 'Yearly price (INR)',
    formKey: 'yearly',
    errKey: 'yearlyPriceMinor',
    inputMode: 'decimal',
    required: true,
  },
  {
    id: 'plan-max-staff',
    label: 'Max staff per owner',
    formKey: 'maxStaff',
    errKey: 'maxStaffPerOwner',
    inputMode: 'numeric',
    required: true,
  },
  {
    id: 'plan-desc',
    label: 'Description',
    formKey: 'description',
    errKey: 'description',
    required: false,
  },
];

export function getPlanTone(status: PlanStatus): BadgeTone {
  if (status === 'PUBLISHED') return 'success';
  if (status === 'ARCHIVED') return 'warning';
  return 'neutral';
}

export function validateAdminPlanInput(
  isEditing: boolean,
  raw: {
    code: string;
    name: string;
    description: string;
    monthly: string;
    yearly: string;
    maxStaff: string;
  },
): ValidationResult<CreateSubscriptionPlanInput | UpdateSubscriptionPlanInput> {
  const payload = {
    ...(isEditing ? {} : { code: raw.code }),
    name: raw.name,
    description: raw.description,
    monthlyPriceMinor: parseRupeesToMinor(raw.monthly) ?? 0,
    yearlyPriceMinor: parseRupeesToMinor(raw.yearly) ?? 0,
    maxShopsPerOwner: 1,
    maxStaffPerOwner: Number.parseInt(raw.maxStaff.trim(), 10) || 0,
  };
  return validateWithSchema(
    isEditing ? UpdateSubscriptionPlanSchema : CreateSubscriptionPlanSchema,
    payload,
  );
}

export function validateOwnerSubscriptionInput(raw: {
  planId: string;
  status: OwnerSubscriptionStatus;
  billingCycle: BillingCycle;
  maxStaff: string;
  extendDays: string;
}): ValidationResult<AdminUpdateOwnerSubscriptionInput> {
  const parsedStaff = Number.parseInt(raw.maxStaff.trim(), 10);
  const parsedExtend = raw.extendDays.trim()
    ? Number.parseInt(raw.extendDays.trim(), 10)
    : undefined;
  return validateWithSchema(AdminUpdateOwnerSubscriptionSchema, {
    ...(raw.planId ? { planId: raw.planId } : {}),
    status: raw.status,
    billingCycle: raw.billingCycle,
    maxStaffPerOwner: Number.isFinite(parsedStaff) ? parsedStaff : 0,
    ...(parsedExtend !== undefined ? { extendDays: parsedExtend } : {}),
  });
}

export function buildPlanActionItems(input: {
  id: string;
  status: PlanStatus;
  busy: boolean;
  onEdit: () => void;
  onPublish: (id: string) => Promise<boolean>;
  onArchive: () => void;
}): AdminActionItem[] {
  return [
    {
      label: 'Edit',
      variant: 'secondary',
      disabled: input.busy || input.status === 'ARCHIVED',
      onClick: input.onEdit,
    },
    ...(input.status === 'DRAFT'
      ? [
          {
            label: 'Publish',
            variant: 'primary' as const,
            disabled: input.busy,
            onClick: () => void input.onPublish(input.id),
          },
        ]
      : []),
    ...(input.status !== 'ARCHIVED'
      ? [
          {
            label: 'Archive',
            variant: 'danger' as const,
            disabled: input.busy,
            onClick: input.onArchive,
          },
        ]
      : []),
  ];
}

export type SubscriptionFormState = {
  planId: string;
  status: OwnerSubscriptionStatus;
  cycle: BillingCycle;
  maxStaff: string;
  extendDays: string;
};

export function buildSubscriptionSelectFields(
  form: SubscriptionFormState,
  publishedPlans: readonly SubscriptionPlanDto[],
  setForm: Dispatch<SetStateAction<SubscriptionFormState>>,
) {
  const toOpts = (vals: readonly string[]) => vals.map((value) => ({ value, label: value }));
  return [
    {
      id: 'sub-plan',
      label: 'Assign published plan',
      value: form.planId,
      options: [
        { value: '', label: 'Keep existing plan snapshot' },
        ...publishedPlans.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` })),
      ],
      onChange: (v: string) =>
        setForm((p) => ({
          ...p,
          planId: v,
          cycle: v && p.cycle === 'TRIAL' ? 'MONTHLY' : p.cycle,
          status: v ? 'ACTIVE' : p.status,
        })),
    },
    {
      id: 'sub-cycle',
      label: 'Billing cycle',
      value: form.cycle,
      options: toOpts(BILLING_CYCLES),
      onChange: (v: string) => setForm((p) => ({ ...p, cycle: v as BillingCycle })),
    },
    {
      id: 'sub-status',
      label: 'Subscription status',
      value: form.status,
      options: toOpts(SUBSCRIPTION_STATUSES),
      onChange: (v: string) => setForm((p) => ({ ...p, status: v as OwnerSubscriptionStatus })),
    },
  ];
}
