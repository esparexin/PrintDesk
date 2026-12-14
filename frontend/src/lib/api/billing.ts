import {
  BILLING_ROUTES,
  type AdminBillingConfigDto,
  type AdminBillingListQuery,
  type AdminOfflinePaymentDecisionInput,
  type BillingInvoiceDto,
  type BillingInvoiceListResponse,
  type BillingPaymentDto,
  type BillingPaymentListResponse,
  type CreateRazorpayOrderInput,
  type CreateRazorpayOrderResponse,
  type OwnerBillingOverviewResponse,
  type SubmitOfflinePaymentInput,
  type VerifyRazorpayPaymentInput,
} from '@printdesk/contracts';
import { apiRequest, interpolateRoutePath } from '../apiClient';
import { buildAdminListPath } from './admin';

export function getBillingOverview(options?: {
  signal?: AbortSignal;
}): Promise<OwnerBillingOverviewResponse> {
  return apiRequest<OwnerBillingOverviewResponse>(BILLING_ROUTES.overview, {
    signal: options?.signal,
    dedupe: false,
  });
}

export function createRazorpayOrder(
  input: CreateRazorpayOrderInput,
): Promise<CreateRazorpayOrderResponse> {
  return apiRequest<CreateRazorpayOrderResponse>(BILLING_ROUTES.createRazorpayOrder, {
    method: 'POST',
    body: input,
  });
}

export function verifyRazorpayPayment(
  input: VerifyRazorpayPaymentInput,
): Promise<BillingPaymentDto> {
  return apiRequest<BillingPaymentDto>(BILLING_ROUTES.verifyRazorpayPayment, {
    method: 'POST',
    body: input,
  });
}

export function submitOfflinePayment(input: SubmitOfflinePaymentInput): Promise<BillingPaymentDto> {
  return apiRequest<BillingPaymentDto>(BILLING_ROUTES.submitOfflinePayment, {
    method: 'POST',
    body: input,
  });
}

export function getBillingInvoice(
  invoiceId: string,
  options?: { signal?: AbortSignal },
): Promise<BillingInvoiceDto> {
  return apiRequest<BillingInvoiceDto>(
    interpolateRoutePath(BILLING_ROUTES.invoiceDetail, { invoiceId }),
    { signal: options?.signal, dedupe: false },
  );
}

export function listAdminPayments(
  query?: Partial<AdminBillingListQuery>,
  options?: { signal?: AbortSignal },
): Promise<BillingPaymentListResponse> {
  return apiRequest<BillingPaymentListResponse>(
    buildAdminListPath(BILLING_ROUTES.adminPayments, query),
    { signal: options?.signal, dedupe: false },
  );
}

export function decideAdminOfflinePayment(
  paymentId: string,
  input: AdminOfflinePaymentDecisionInput,
): Promise<BillingPaymentDto> {
  return apiRequest<BillingPaymentDto>(
    interpolateRoutePath(BILLING_ROUTES.adminOfflineDecision, { paymentId }),
    { method: 'POST', body: input },
  );
}

export function listAdminInvoices(
  query?: Partial<AdminBillingListQuery>,
  options?: { signal?: AbortSignal },
): Promise<BillingInvoiceListResponse> {
  return apiRequest<BillingInvoiceListResponse>(
    buildAdminListPath(BILLING_ROUTES.adminInvoices, query),
    { signal: options?.signal, dedupe: false },
  );
}

export function getAdminBillingConfig(options?: {
  signal?: AbortSignal;
}): Promise<AdminBillingConfigDto> {
  return apiRequest<AdminBillingConfigDto>(BILLING_ROUTES.adminConfig, {
    signal: options?.signal,
    dedupe: false,
  });
}
