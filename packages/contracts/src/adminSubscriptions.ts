import { z } from 'zod';
import { createPaginatedResponseSchema, PaginationQuerySchema } from './api.js';
import { EmailSchema } from './auth.js';

export const PLAN_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export const PlanStatusSchema = z.enum(PLAN_STATUSES);
export type PlanStatus = z.infer<typeof PlanStatusSchema>;

export const SUBSCRIPTION_STATUSES = ['TRIAL', 'ACTIVE', 'EXPIRED'] as const;
export const SubscriptionStatusSchema = z.enum(SUBSCRIPTION_STATUSES);
export type OwnerSubscriptionStatus = z.infer<typeof SubscriptionStatusSchema>;

export const BILLING_CYCLES = ['TRIAL', 'MONTHLY', 'YEARLY'] as const;
export const BillingCycleSchema = z.enum(BILLING_CYCLES);
export type BillingCycle = z.infer<typeof BillingCycleSchema>;

export const SUBSCRIPTION_POLICY = {
  trialDays: 30,
  defaultTrialMaxShopsPerOwner: 1,
  defaultTrialMaxStaffPerOwner: 2,
  currency: 'INR',
} as const;

export const ADMIN_ROUTES = {
  dashboard: '/api/v1/admin/dashboard',
  shops: '/api/v1/admin/shops',
  shopStatus: '/api/v1/admin/shops/:shopId/status',
  users: '/api/v1/admin/users',
  userStatus: '/api/v1/admin/users/:userId/status',
  userRole: '/api/v1/admin/users/:userId/role',
  plans: '/api/v1/admin/plans',
  planById: '/api/v1/admin/plans/:planId',
  publishPlan: '/api/v1/admin/plans/:planId/publish',
  archivePlan: '/api/v1/admin/plans/:planId/archive',
  subscriptions: '/api/v1/admin/subscriptions',
  ownerSubscription: '/api/v1/admin/owners/:ownerUserId/subscription',
  activity: '/api/v1/admin/activity',
} as const;

export const PlanCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Plan code must use lowercase letters, digits, and hyphens');

export const PlanNameSchema = z.string().trim().min(2).max(80);
export const PlanPriceMinorSchema = z.number().int().positive().max(1_000_000_000);
export const PlanLimitSchema = z.number().int().positive().max(500);

export const CreateSubscriptionPlanSchema = z.object({
  code: PlanCodeSchema,
  name: PlanNameSchema,
  description: z.string().trim().max(240).default(''),
  monthlyPriceMinor: PlanPriceMinorSchema,
  yearlyPriceMinor: PlanPriceMinorSchema,
  maxShopsPerOwner: z.number().int().positive().max(100),
  maxStaffPerOwner: PlanLimitSchema,
});
export type CreateSubscriptionPlanInput = z.infer<typeof CreateSubscriptionPlanSchema>;

export const UpdateSubscriptionPlanSchema = z
  .object({
    name: PlanNameSchema.optional(),
    description: z.string().trim().max(240).optional(),
    monthlyPriceMinor: PlanPriceMinorSchema.optional(),
    yearlyPriceMinor: PlanPriceMinorSchema.optional(),
    maxShopsPerOwner: z.number().int().positive().max(100).optional(),
    maxStaffPerOwner: PlanLimitSchema.optional(),
  })
  .refine((val) => Object.values(val).some((entry) => entry !== undefined), {
    message: 'At least one plan field must be updated',
  });
export type UpdateSubscriptionPlanInput = z.infer<typeof UpdateSubscriptionPlanSchema>;

export const SubscriptionPlanDtoSchema = z.object({
  id: z.string().min(1),
  code: PlanCodeSchema,
  name: PlanNameSchema,
  description: z.string(),
  status: PlanStatusSchema,
  currency: z.literal(SUBSCRIPTION_POLICY.currency),
  monthlyPriceMinor: PlanPriceMinorSchema,
  yearlyPriceMinor: PlanPriceMinorSchema,
  maxShopsPerOwner: z.number().int().positive().max(100),
  maxStaffPerOwner: PlanLimitSchema,
  publishedAt: z.iso.datetime().nullable(),
  archivedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type SubscriptionPlanDto = z.infer<typeof SubscriptionPlanDtoSchema>;

export const SubscriptionPlanListResponseSchema = z.object({
  items: z.array(SubscriptionPlanDtoSchema),
});
export type SubscriptionPlanListResponse = z.infer<typeof SubscriptionPlanListResponseSchema>;

export const OwnerSubscriptionDtoSchema = z.object({
  id: z.string().min(1),
  ownerUserId: z.string().min(1),
  planId: z.string().min(1).nullable(),
  planCode: z.string().min(1).nullable(),
  planName: z.string().min(1),
  status: SubscriptionStatusSchema,
  billingCycle: BillingCycleSchema,
  currency: z.literal(SUBSCRIPTION_POLICY.currency),
  lockedPriceMinor: z.number().int().nonnegative().nullable(),
  maxShopsPerOwner: z.number().int().positive().max(100),
  maxStaffPerOwner: PlanLimitSchema,
  trialStartedAt: z.iso.datetime(),
  trialEndsAt: z.iso.datetime(),
  currentPeriodStart: z.iso.datetime().nullable(),
  currentPeriodEnd: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});
export type OwnerSubscriptionDto = z.infer<typeof OwnerSubscriptionDtoSchema>;

export const OwnerSubscriptionListResponseSchema = createPaginatedResponseSchema(
  OwnerSubscriptionDtoSchema,
);
export type OwnerSubscriptionListResponse = z.infer<typeof OwnerSubscriptionListResponseSchema>;

export const AdminDashboardSummaryDtoSchema = z.object({
  totalOwners: z.number().int().nonnegative(),
  totalShops: z.number().int().nonnegative(),
  activeShops: z.number().int().nonnegative(),
  totalStaff: z.number().int().nonnegative(),
  trialSubscriptions: z.number().int().nonnegative(),
  activeSubscriptions: z.number().int().nonnegative(),
  expiredSubscriptions: z.number().int().nonnegative(),
  publishedPlans: z.number().int().nonnegative(),
});
export type AdminDashboardSummaryDto = z.infer<typeof AdminDashboardSummaryDtoSchema>;

export const AdminListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(80).optional(),
});
export type AdminListQuery = z.infer<typeof AdminListQuerySchema>;

export const AdminShopRowDtoSchema = z.object({
  shopId: z.string().min(1),
  shopName: z.string().min(1),
  shopSlug: z.string().min(1),
  isActive: z.boolean(),
  archivedAt: z.iso.datetime().nullable(),
  ownerUserId: z.string().min(1),
  ownerEmail: EmailSchema,
  ownerName: z.string().nullable(),
  ownerActive: z.boolean(),
  staffCount: z.number().int().nonnegative(),
  subscriptionStatus: SubscriptionStatusSchema,
  trialEndsAt: z.iso.datetime().nullable(),
  currentPeriodEnd: z.iso.datetime().nullable(),
  maxStaffPerOwner: PlanLimitSchema,
  createdAt: z.iso.datetime(),
});
export type AdminShopRowDto = z.infer<typeof AdminShopRowDtoSchema>;

export const AdminShopListResponseSchema = createPaginatedResponseSchema(AdminShopRowDtoSchema);
export type AdminShopListResponse = z.infer<typeof AdminShopListResponseSchema>;

export const AdminUpdateShopStatusSchema = z
  .object({
    isActive: z.boolean().optional(),
    ownerActive: z.boolean().optional(),
  })
  .refine((val) => val.isActive !== undefined || val.ownerActive !== undefined, {
    message: 'Specify shop or owner account status to update',
  });
export type AdminUpdateShopStatusInput = z.infer<typeof AdminUpdateShopStatusSchema>;

export const AdminUpdateOwnerSubscriptionSchema = z
  .object({
    status: SubscriptionStatusSchema.optional(),
    planId: z.string().trim().min(1).optional(),
    billingCycle: BillingCycleSchema.optional(),
    extendDays: z.number().int().min(1).max(365).optional(),
    maxStaffPerOwner: PlanLimitSchema.optional(),
  })
  .refine((val) => Object.values(val).some((entry) => entry !== undefined), {
    message: 'At least one subscription field must be provided',
  });
export type AdminUpdateOwnerSubscriptionInput = z.infer<typeof AdminUpdateOwnerSubscriptionSchema>;

export const AdminActivityItemDtoSchema = z.object({
  id: z.string().min(1),
  action: z.string().min(1),
  targetType: z.string().min(1),
  targetId: z.string().nullable(),
  actorEmail: z.string().nullable(),
  summary: z.string().min(1),
  createdAt: z.iso.datetime(),
});
export type AdminActivityItemDto = z.infer<typeof AdminActivityItemDtoSchema>;

export const AdminActivityResponseSchema = createPaginatedResponseSchema(
  AdminActivityItemDtoSchema,
);
export type AdminActivityResponse = z.infer<typeof AdminActivityResponseSchema>;

function toMs(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

type SubscriptionWindowInput = {
  status: OwnerSubscriptionStatus;
  trialEndsAt: Date | string | null;
  currentPeriodEnd: Date | string | null;
};

/** Resolves effective owner subscription status considering trial and paid period expiry timestamps. */
export function resolveEffectiveOwnerSubscriptionStatus(
  sub: SubscriptionWindowInput,
  nowMs: number = Date.now(),
): OwnerSubscriptionStatus {
  if (sub.status === 'EXPIRED') return 'EXPIRED';
  if (sub.status === 'TRIAL') {
    const endsAt = toMs(sub.trialEndsAt);
    return endsAt !== null && endsAt > nowMs ? 'TRIAL' : 'EXPIRED';
  }
  const periodEnd = toMs(sub.currentPeriodEnd);
  return periodEnd !== null && periodEnd > nowMs ? 'ACTIVE' : 'EXPIRED';
}

/** Returns true when an owner's subscription allows accepting new customer upload orders. */
export function isOwnerSubscriptionAcceptingOrders(
  sub: SubscriptionWindowInput,
  nowMs: number = Date.now(),
): boolean {
  return resolveEffectiveOwnerSubscriptionStatus(sub, nowMs) !== 'EXPIRED';
}

/** Computes the initial 30-day free trial window from first shop activation. */
export function computeTrialWindow(start: Date = new Date()): {
  trialStartedAt: Date;
  trialEndsAt: Date;
} {
  const trialStartedAt = new Date(start.getTime());
  const trialEndsAt = new Date(start.getTime() + SUBSCRIPTION_POLICY.trialDays * 86_400_000);
  return { trialStartedAt, trialEndsAt };
}

/** Returns true when adding an operator stays within the configured staff quota. */
export function canAddOwnerStaff(currentStaffCount: number, maxStaffPerOwner: number): boolean {
  return currentStaffCount < maxStaffPerOwner;
}
