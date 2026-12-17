import { z } from 'zod';
import {
  OwnerSubscriptionDtoSchema,
  PlanLimitSchema,
  PlanPriceMinorSchema,
  SUBSCRIPTION_POLICY,
  SubscriptionPlanDtoSchema,
} from './adminSubscriptions.js';
import { createPaginatedResponseSchema, PaginationQuerySchema } from './api.js';
import { EmailSchema } from './auth.js';

export const PAID_BILLING_CYCLES = ['MONTHLY', 'YEARLY'] as const;
export const PaidBillingCycleSchema = z.enum(PAID_BILLING_CYCLES);
export type PaidBillingCycle = z.infer<typeof PaidBillingCycleSchema>;

export const PAYMENT_METHODS = ['RAZORPAY', 'OFFLINE'] as const;
export const PaymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const PAYMENT_STATUSES = [
  'INITIATED',
  'PENDING_VERIFICATION',
  'SUCCEEDED',
  'FAILED',
  'REJECTED',
] as const;
export const PaymentStatusSchema = z.enum(PAYMENT_STATUSES);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export const OFFLINE_PAYMENT_MODES = ['UPI', 'BANK_TRANSFER', 'CASH', 'OTHER'] as const;
export const OfflinePaymentModeSchema = z.enum(OFFLINE_PAYMENT_MODES);
export type OfflinePaymentMode = z.infer<typeof OfflinePaymentModeSchema>;

export const INVOICE_STATUSES = ['ISSUED', 'PAID', 'VOID'] as const;
export const InvoiceStatusSchema = z.enum(INVOICE_STATUSES);
export type InvoiceStatus = z.infer<typeof InvoiceStatusSchema>;

export const BILLING_ROUTES = {
  overview: '/api/v1/billing/overview',
  createRazorpayOrder: '/api/v1/billing/razorpay/orders',
  verifyRazorpayPayment: '/api/v1/billing/razorpay/verify',
  submitOfflinePayment: '/api/v1/billing/offline-payments',
  invoiceDetail: '/api/v1/billing/invoices/:invoiceId',
  razorpayWebhook: '/api/v1/webhooks/razorpay',
  adminPayments: '/api/v1/admin/payments',
  adminConfig: '/api/v1/admin/payments/config',
  adminOfflineDecision: '/api/v1/admin/payments/:paymentId/decision',
  adminInvoices: '/api/v1/admin/invoices',
} as const;

export const CreateRazorpayOrderSchema = z.object({
  planId: z.string().trim().min(1).max(64),
  billingCycle: PaidBillingCycleSchema,
});
export type CreateRazorpayOrderInput = z.infer<typeof CreateRazorpayOrderSchema>;

export const CreateRazorpayOrderResponseSchema = z.object({
  paymentId: z.string().min(1),
  invoiceId: z.string().min(1),
  invoiceNumber: z.string().min(1),
  razorpayKeyId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  amountMinor: PlanPriceMinorSchema,
  currency: z.literal(SUBSCRIPTION_POLICY.currency),
  planName: z.string().min(1),
  billingCycle: PaidBillingCycleSchema,
  prefillEmail: EmailSchema,
  prefillName: z.string().nullable(),
});
export type CreateRazorpayOrderResponse = z.infer<typeof CreateRazorpayOrderResponseSchema>;

export const VerifyRazorpayPaymentSchema = z.object({
  paymentId: z.string().trim().min(1).max(64),
  razorpayOrderId: z.string().trim().min(4).max(120),
  razorpayPaymentId: z.string().trim().min(4).max(120),
  razorpaySignature: z.string().trim().min(16).max(256),
});
export type VerifyRazorpayPaymentInput = z.infer<typeof VerifyRazorpayPaymentSchema>;

export const SubmitOfflinePaymentSchema = z.object({
  planId: z.string().trim().min(1).max(64),
  billingCycle: PaidBillingCycleSchema,
  offlineMode: OfflinePaymentModeSchema,
  referenceNumber: z.string().trim().min(3).max(80),
  notes: z.string().trim().max(240).optional(),
});
export type SubmitOfflinePaymentInput = z.infer<typeof SubmitOfflinePaymentSchema>;

export const AdminOfflinePaymentDecisionSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    rejectionReason: z.string().trim().min(3).max(240).optional(),
  })
  .refine((val) => val.decision === 'APPROVE' || Boolean(val.rejectionReason), {
    message: 'Provide a reason when rejecting an offline payment',
    path: ['rejectionReason'],
  });
export type AdminOfflinePaymentDecisionInput = z.infer<typeof AdminOfflinePaymentDecisionSchema>;

export const AdminBillingListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(80).optional(),
  status: PaymentStatusSchema.optional(),
});
export type AdminBillingListQuery = z.infer<typeof AdminBillingListQuerySchema>;

const BillingChargeSnapshotFields = {
  planId: z.string().min(1),
  planCode: z.string().min(1),
  planName: z.string().min(1),
  billingCycle: PaidBillingCycleSchema,
  method: PaymentMethodSchema,
  amountMinor: PlanPriceMinorSchema,
  currency: z.literal(SUBSCRIPTION_POLICY.currency),
};

export const BillingPaymentDtoSchema = z.object({
  id: z.string().min(1),
  ownerUserId: z.string().min(1),
  ownerEmail: EmailSchema.nullable(),
  ...BillingChargeSnapshotFields,
  status: PaymentStatusSchema,
  maxShopsPerOwner: z.number().int().positive().max(100),
  maxStaffPerOwner: PlanLimitSchema,
  razorpayOrderId: z.string().nullable(),
  razorpayPaymentId: z.string().nullable(),
  offlineMode: OfflinePaymentModeSchema.nullable(),
  referenceNumber: z.string().nullable(),
  notes: z.string().nullable(),
  rejectedReason: z.string().nullable(),
  invoiceId: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  receiptNumber: z.string().nullable(),
  submittedAt: z.iso.datetime(),
  verifiedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type BillingPaymentDto = z.infer<typeof BillingPaymentDtoSchema>;

export const BillingInvoiceDtoSchema = z.object({
  id: z.string().min(1),
  invoiceNumber: z.string().min(1),
  receiptNumber: z.string().nullable(),
  ownerUserId: z.string().min(1),
  ownerEmail: EmailSchema,
  shopName: z.string().nullable(),
  paymentId: z.string().min(1),
  ...BillingChargeSnapshotFields,
  status: InvoiceStatusSchema,
  periodStart: z.iso.datetime().nullable(),
  periodEnd: z.iso.datetime().nullable(),
  issuedAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
});
export type BillingInvoiceDto = z.infer<typeof BillingInvoiceDtoSchema>;

export const BillingPaymentListResponseSchema =
  createPaginatedResponseSchema(BillingPaymentDtoSchema);
export type BillingPaymentListResponse = z.infer<typeof BillingPaymentListResponseSchema>;

export const BillingInvoiceListResponseSchema =
  createPaginatedResponseSchema(BillingInvoiceDtoSchema);
export type BillingInvoiceListResponse = z.infer<typeof BillingInvoiceListResponseSchema>;

export const OwnerBillingOverviewResponseSchema = z.object({
  subscription: OwnerSubscriptionDtoSchema.nullable(),
  plans: z.array(SubscriptionPlanDtoSchema),
  payments: z.array(BillingPaymentDtoSchema),
  invoices: z.array(BillingInvoiceDtoSchema),
  razorpayEnabled: z.boolean(),
});
export type OwnerBillingOverviewResponse = z.infer<typeof OwnerBillingOverviewResponseSchema>;

export const RazorpayModeSchema = z.enum(['live', 'test', 'unconfigured']);
export type RazorpayMode = z.infer<typeof RazorpayModeSchema>;

export const AdminBillingConfigDtoSchema = z.object({
  razorpayCheckoutConfigured: z.boolean(),
  razorpayWebhookConfigured: z.boolean(),
  razorpayMode: RazorpayModeSchema,
  webhookPath: z.literal(BILLING_ROUTES.razorpayWebhook),
  manualOfflineEnabled: z.literal(true),
});
export type AdminBillingConfigDto = z.infer<typeof AdminBillingConfigDtoSchema>;

export const RazorpayWebhookResponseSchema = z.object({
  received: z.literal(true),
  ignored: z.boolean().optional(),
  paymentId: z.string().min(1).optional(),
});
export type RazorpayWebhookResponse = z.infer<typeof RazorpayWebhookResponseSchema>;

export const BILLING_CYCLE_DAYS: Record<PaidBillingCycle, number> = {
  MONTHLY: 30,
  YEARLY: 365,
};

/** Selects the authoritative integer minor-unit price for a plan and paid billing cycle. */
export function resolvePlanCyclePriceMinor(
  plan: { monthlyPriceMinor: number; yearlyPriceMinor: number },
  billingCycle: PaidBillingCycle,
): number {
  return billingCycle === 'YEARLY' ? plan.yearlyPriceMinor : plan.monthlyPriceMinor;
}

/**
 * Computes subscription period dates, preserving remaining days on active paid renewals.
 */
export function computeSubscriptionRenewalWindow(input: {
  currentStatus?: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | null | undefined;
  currentPeriodEnd?: Date | string | null | undefined;
  cycle: PaidBillingCycle;
  now?: Date;
}): { periodStart: Date; periodEnd: Date } {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const prevMs =
    input.currentPeriodEnd instanceof Date
      ? input.currentPeriodEnd.getTime()
      : input.currentPeriodEnd
        ? Date.parse(input.currentPeriodEnd)
        : Number.NaN;
  const startMs =
    input.currentStatus === 'ACTIVE' && Number.isFinite(prevMs) && prevMs > nowMs ? prevMs : nowMs;
  const periodStart = new Date(startMs);
  const periodEnd = new Date(startMs + BILLING_CYCLE_DAYS[input.cycle] * 86_400_000);
  return { periodStart, periodEnd };
}
