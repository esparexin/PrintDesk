import {
  canRolePerform,
  CreateRazorpayOrderSchema,
  SubmitOfflinePaymentSchema,
  VerifyRazorpayPaymentSchema,
  type AdminBillingConfigDto,
  type BillingInvoiceDto,
  type BillingInvoiceListResponse,
  type BillingPaymentDto,
  type BillingPaymentListResponse,
  type CreateRazorpayOrderResponse,
  type OwnerBillingOverviewResponse,
  type RazorpayWebhookResponse,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  createServiceUnavailableError,
  createValidationError,
  parseWithSchema,
  type BillingInvoiceRepository,
  type BillingPaymentRepository,
  type OwnerSubscriptionRepository,
  type RazorpayGateway,
  type SubscriptionPlanRepository,
} from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';
import { toOwnerSubscriptionDto, toPlanDto } from './adminMappers.js';
import { activateBillingPayment } from './billingActivation.js';
import { createAdminBillingActions } from './billingAdminActions.js';
import { preparePendingBillingCharge } from './billingCharge.js';
import { recordBillingAudit, toBillingInvoiceDto, toBillingPaymentDto } from './billingMappers.js';
import { processRazorpayWebhook } from './billingWebhook.js';

export interface BillingServiceDeps {
  paymentRepos: BillingPaymentRepository;
  invoiceRepos: BillingInvoiceRepository;
  planRepos: SubscriptionPlanRepository;
  subscriptionRepos: OwnerSubscriptionRepository;
  shopRepos: Pick<ShopRepositories, 'listMembershipsForUser'>;
  authRepos: Pick<AuthRepositories, 'findUserById' | 'recordAudit'>;
  razorpay: RazorpayGateway;
  now?: () => Date;
}

export interface BillingService {
  getOwnerOverview(actorUserId: string): Promise<OwnerBillingOverviewResponse>;
  createRazorpayOrder(actorUserId: string, rawInput: unknown): Promise<CreateRazorpayOrderResponse>;
  verifyRazorpayPayment(actorUserId: string, rawInput: unknown): Promise<BillingPaymentDto>;
  submitOfflinePayment(actorUserId: string, rawInput: unknown): Promise<BillingPaymentDto>;
  getOwnerInvoice(
    invoiceId: string,
    actorUserId: string,
    isSuperAdmin: boolean,
  ): Promise<BillingInvoiceDto>;
  handleRazorpayWebhook(
    rawBody: Buffer,
    signatureHeader: string | undefined,
  ): Promise<RazorpayWebhookResponse>;
  listAdminPayments(rawQuery: unknown): Promise<BillingPaymentListResponse>;
  decideOfflinePayment(
    paymentId: string,
    actorUserId: string,
    rawInput: unknown,
    actorRoleKey?: string,
  ): Promise<BillingPaymentDto>;
  listAdminInvoices(rawQuery: unknown): Promise<BillingInvoiceListResponse>;
  getAdminConfig(): AdminBillingConfigDto;
}

/** Coordinates Razorpay checkout, webhooks, offline payment verification, and billing records. */
export function createBillingService(deps: BillingServiceDeps): BillingService {
  const now = deps.now ?? (() => new Date());
  const chargeDeps = { ...deps, now };
  const adminActions = createAdminBillingActions({ ...chargeDeps, razorpay: deps.razorpay });

  return {
    async getOwnerOverview(actorUserId) {
      const [memberships, publishedPlans, payments, invoices] = await Promise.all([
        deps.shopRepos.listMembershipsForUser(actorUserId),
        deps.planRepos.listPublished(),
        deps.paymentRepos.listByOwner(actorUserId),
        deps.invoiceRepos.listByOwner(actorUserId),
      ]);
      const owned = memberships.find((m) => canRolePerform(m.role, 'canManageBilling'));
      if (memberships.length > 0 && !owned) {
        throw createForbiddenError('Only shop owners can access subscription billing');
      }
      const existingSub = owned
        ? await deps.subscriptionRepos.ensureTrialForOwner(actorUserId, now())
        : await deps.subscriptionRepos.findByOwnerUserId(actorUserId);
      return {
        subscription: existingSub ? toOwnerSubscriptionDto(existingSub, now().getTime()) : null,
        plans: publishedPlans.map(toPlanDto),
        payments: payments.map(toBillingPaymentDto),
        invoices: invoices.map(toBillingInvoiceDto),
        razorpayEnabled: deps.razorpay.isConfigured(),
      };
    },

    async createRazorpayOrder(actorUserId, rawInput) {
      const razorpayKeyId = deps.razorpay.getKeyId();
      if (!deps.razorpay.isConfigured() || !razorpayKeyId) {
        throw createServiceUnavailableError(
          'Razorpay payment gateway is not configured',
          'Online payment gateway is currently unavailable. Use offline payment submission or contact support.',
        );
      }
      const input = parseWithSchema(CreateRazorpayOrderSchema, rawInput);
      const { user, plan, invoice, payment } = await preparePendingBillingCharge(
        chargeDeps,
        actorUserId,
        input.planId,
        input.billingCycle,
        'RAZORPAY',
      );
      try {
        const order = await deps.razorpay.createOrder({
          amountMinor: payment.amountMinor,
          currency: plan.currency,
          receipt: invoice.invoiceNumber,
          notes: {
            paymentId: payment.id,
            invoiceNumber: invoice.invoiceNumber,
            ownerUserId: actorUserId,
            planCode: plan.code,
            billingCycle: input.billingCycle,
          },
        });
        await deps.paymentRepos.attachRazorpayOrderId(payment.id, order.id);
        await recordBillingAudit(deps.authRepos, {
          actorUserId,
          action: 'BILLING_RAZORPAY_ORDER_CREATED',
          targetType: 'BILLING_PAYMENT',
          targetId: payment.id,
        });
        return {
          paymentId: payment.id,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          razorpayKeyId,
          razorpayOrderId: order.id,
          amountMinor: payment.amountMinor,
          currency: plan.currency,
          planName: plan.name,
          billingCycle: input.billingCycle,
          prefillEmail: user.email,
          prefillName: user.name,
        };
      } catch (err) {
        await Promise.allSettled([
          deps.paymentRepos.markFailedAtomically(payment.id, 'Failed to create Razorpay order'),
          deps.invoiceRepos.markVoid(invoice.id),
        ]);
        throw err;
      }
    },

    async verifyRazorpayPayment(actorUserId, rawInput) {
      if (!deps.razorpay.isConfigured()) {
        throw createServiceUnavailableError('Razorpay gateway is not configured');
      }
      const input = parseWithSchema(VerifyRazorpayPaymentSchema, rawInput);
      const payment = await deps.paymentRepos.findById(input.paymentId);
      if (!payment) throw createNotFoundError('Billing payment not found');
      if (payment.ownerUserId !== actorUserId) {
        throw createForbiddenError('You do not have permission to verify this payment');
      }
      if (payment.method !== 'RAZORPAY' || payment.razorpayOrderId !== input.razorpayOrderId) {
        throw createConflictError('Razorpay order mismatch for this payment');
      }
      const valid = deps.razorpay.verifyCheckoutSignature({
        razorpayOrderId: input.razorpayOrderId,
        razorpayPaymentId: input.razorpayPaymentId,
        razorpaySignature: input.razorpaySignature,
      });
      if (!valid) {
        await recordBillingAudit(deps.authRepos, {
          actorUserId,
          action: 'BILLING_RAZORPAY_SIGNATURE_REJECTED',
          targetType: 'BILLING_PAYMENT',
          targetId: payment.id,
        });
        throw createValidationError('Invalid Razorpay payment signature');
      }
      const result = await activateBillingPayment(deps, {
        payment,
        razorpayPaymentId: input.razorpayPaymentId,
        verifiedAt: now(),
        verifiedByUserId: actorUserId,
        auditAction: 'BILLING_RAZORPAY_PAYMENT_SUCCEEDED',
      });
      return toBillingPaymentDto(result.payment);
    },

    async submitOfflinePayment(actorUserId, rawInput) {
      const input = parseWithSchema(SubmitOfflinePaymentSchema, rawInput);
      const { payment } = await preparePendingBillingCharge(
        chargeDeps,
        actorUserId,
        input.planId,
        input.billingCycle,
        'OFFLINE',
        {
          offlineMode: input.offlineMode,
          referenceNumber: input.referenceNumber,
          notes: input.notes,
        },
      );
      await recordBillingAudit(deps.authRepos, {
        actorUserId,
        action: 'BILLING_OFFLINE_PAYMENT_SUBMITTED',
        targetType: 'BILLING_PAYMENT',
        targetId: payment.id,
      });
      return toBillingPaymentDto(payment);
    },

    async getOwnerInvoice(invoiceId, actorUserId, isSuperAdmin) {
      const invoice = await deps.invoiceRepos.findById(invoiceId);
      if (!invoice) throw createNotFoundError('Invoice not found');
      if (!isSuperAdmin && invoice.ownerUserId !== actorUserId) {
        throw createForbiddenError('You do not have permission to view this invoice');
      }
      return toBillingInvoiceDto(invoice);
    },

    handleRazorpayWebhook(rawBody, signatureHeader) {
      return processRazorpayWebhook(
        { ...chargeDeps, razorpay: deps.razorpay },
        rawBody,
        signatureHeader,
      );
    },

    ...adminActions,
  };
}
