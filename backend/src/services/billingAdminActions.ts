import {
  AdminBillingListQuerySchema,
  AdminOfflinePaymentDecisionSchema,
  BILLING_ROUTES,
  createPaginationMeta,
  type AdminBillingConfigDto,
  type BillingInvoiceListResponse,
  type BillingPaymentDto,
  type BillingPaymentListResponse,
} from '@printdesk/contracts';
import {
  createConflictError,
  createNotFoundError,
  parseWithSchema,
  type BillingInvoiceRepository,
  type BillingPaymentRepository,
  type OwnerSubscriptionRepository,
  type RazorpayGateway,
} from '@printdesk/server-core';
import type { AuthRepositories } from '../repositories/interfaces.js';
import { activateBillingPayment } from './billingActivation.js';
import { recordBillingAudit, toBillingInvoiceDto, toBillingPaymentDto } from './billingMappers.js';

export interface AdminBillingActionsDeps {
  paymentRepos: BillingPaymentRepository;
  invoiceRepos: BillingInvoiceRepository;
  subscriptionRepos: OwnerSubscriptionRepository;
  authRepos: Pick<AuthRepositories, 'recordAudit'>;
  razorpay: Pick<RazorpayGateway, 'isConfigured' | 'isWebhookConfigured' | 'getKeyId'>;
  now: () => Date;
}

/** Creates Super Admin payment verification and invoice listing actions. */
export function createAdminBillingActions(deps: AdminBillingActionsDeps) {
  return {
    async listAdminPayments(rawQuery: unknown): Promise<BillingPaymentListResponse> {
      const query = parseWithSchema(AdminBillingListQuerySchema, rawQuery);
      const { items, total } = await deps.paymentRepos.listAll(query);
      return {
        items: items.map(toBillingPaymentDto),
        pagination: createPaginationMeta(query.page, query.limit, total),
      };
    },

    async decideOfflinePayment(
      paymentId: string,
      actorUserId: string,
      rawInput: unknown,
      actorRoleKey = 'SUPER_ADMIN',
    ): Promise<BillingPaymentDto> {
      const input = parseWithSchema(AdminOfflinePaymentDecisionSchema, rawInput);
      const payment = await deps.paymentRepos.findById(paymentId);
      if (!payment) throw createNotFoundError('Billing payment not found');
      if (payment.method !== 'OFFLINE') {
        throw createConflictError(
          'Only manual offline payments can be reviewed by an administrator',
        );
      }
      if (payment.status !== 'PENDING_VERIFICATION') {
        throw createConflictError('Only pending offline payments can be approved or rejected');
      }

      const verifiedAt = deps.now();
      if (input.decision === 'APPROVE') {
        const result = await activateBillingPayment(deps, {
          payment,
          verifiedAt,
          verifiedByUserId: actorUserId,
          actorRole: actorRoleKey,
          actorScope: 'PLATFORM',
          auditAction: 'ADMIN_OFFLINE_PAYMENT_APPROVED',
        });
        return toBillingPaymentDto(result.payment);
      }

      const rejected = await deps.paymentRepos.markRejectedAtomically({
        paymentId: payment.id,
        reason: input.rejectionReason!,
        verifiedAt,
        verifiedByUserId: actorUserId,
      });
      if (!rejected) {
        throw createConflictError('Payment status changed concurrently before rejection');
      }
      if (rejected.invoiceId) {
        await deps.invoiceRepos.markVoid(rejected.invoiceId);
      }
      await recordBillingAudit(deps.authRepos, {
        actorUserId,
        actorRole: actorRoleKey,
        actorScope: 'PLATFORM',
        action: 'ADMIN_OFFLINE_PAYMENT_REJECTED',
        targetType: 'BILLING_PAYMENT',
        targetId: rejected.id,
      });
      return toBillingPaymentDto(rejected);
    },

    async listAdminInvoices(rawQuery: unknown): Promise<BillingInvoiceListResponse> {
      const query = parseWithSchema(AdminBillingListQuerySchema, rawQuery);
      const { items, total } = await deps.invoiceRepos.listAll(query);
      return {
        items: items.map(toBillingInvoiceDto),
        pagination: createPaginationMeta(query.page, query.limit, total),
      };
    },

    getAdminConfig(): AdminBillingConfigDto {
      const configured = deps.razorpay.isConfigured();
      const keyId = deps.razorpay.getKeyId() ?? '';
      const razorpayMode = !configured
        ? 'unconfigured'
        : keyId.startsWith('rzp_live_')
          ? 'live'
          : 'test';
      return {
        razorpayCheckoutConfigured: configured,
        razorpayWebhookConfigured: deps.razorpay.isWebhookConfigured(),
        razorpayMode,
        webhookPath: BILLING_ROUTES.razorpayWebhook,
        manualOfflineEnabled: true,
      };
    },
  };
}
