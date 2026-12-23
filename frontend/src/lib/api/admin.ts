import {
  ADMIN_ROUTES,
  AdminActivityResponseSchema,
  AdminDashboardSummaryDtoSchema,
  AdminShopListResponseSchema,
  AdminShopRowDtoSchema,
  OwnerSubscriptionDtoSchema,
  OwnerSubscriptionListResponseSchema,
  SubscriptionPlanDtoSchema,
  SubscriptionPlanListResponseSchema,
  type AdminActivityResponse,
  type AdminDashboardSummaryDto,
  type AdminListQuery,
  type AdminShopListResponse,
  type AdminShopRowDto,
  type AdminUpdateOwnerSubscriptionInput,
  type AdminUpdateShopStatusInput,
  type CreateSubscriptionPlanInput,
  type OwnerSubscriptionDto,
  type OwnerSubscriptionListResponse,
  type SubscriptionPlanDto,
  type SubscriptionPlanListResponse,
  type UpdateSubscriptionPlanInput,
} from '@printdesk/contracts';
import { apiRequest, interpolateRoutePath } from '../apiClient';

export type { OwnerSubscriptionListResponse };

export function buildAdminListPath(
  base: string,
  query?: Partial<AdminListQuery> & {
    status?: string | undefined;
    role?: string | undefined;
    roleId?: string | undefined;
  },
): string {
  const params = new URLSearchParams();
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));
  if (query?.search?.trim()) params.set('search', query.search.trim());
  if (query?.status && query.status !== 'ALL') params.set('status', query.status);
  if (query?.role && query.role !== 'ALL') params.set('role', query.role);
  if (query?.roleId && query.roleId !== 'ALL') params.set('roleId', query.roleId);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function getAdminDashboard(options?: {
  signal?: AbortSignal;
}): Promise<AdminDashboardSummaryDto> {
  return apiRequest<AdminDashboardSummaryDto>(ADMIN_ROUTES.dashboard, {
    responseSchema: AdminDashboardSummaryDtoSchema,
    signal: options?.signal,
  });
}

export function listAdminShops(
  query?: Partial<AdminListQuery>,
  options?: { signal?: AbortSignal },
): Promise<AdminShopListResponse> {
  return apiRequest<AdminShopListResponse>(buildAdminListPath(ADMIN_ROUTES.shops, query), {
    responseSchema: AdminShopListResponseSchema,
    signal: options?.signal,
  });
}

export function updateAdminShopStatus(
  shopId: string,
  input: AdminUpdateShopStatusInput,
): Promise<AdminShopRowDto> {
  return apiRequest<AdminShopRowDto>(interpolateRoutePath(ADMIN_ROUTES.shopStatus, { shopId }), {
    method: 'PATCH',
    body: input,
    responseSchema: AdminShopRowDtoSchema,
  });
}

export function listAdminPlans(options?: {
  signal?: AbortSignal;
}): Promise<SubscriptionPlanListResponse> {
  return apiRequest<SubscriptionPlanListResponse>(ADMIN_ROUTES.plans, {
    responseSchema: SubscriptionPlanListResponseSchema,
    signal: options?.signal,
  });
}

export function createAdminPlan(input: CreateSubscriptionPlanInput): Promise<SubscriptionPlanDto> {
  return apiRequest<SubscriptionPlanDto>(ADMIN_ROUTES.plans, {
    method: 'POST',
    body: input,
    responseSchema: SubscriptionPlanDtoSchema,
  });
}

export function updateAdminPlan(
  planId: string,
  input: UpdateSubscriptionPlanInput,
): Promise<SubscriptionPlanDto> {
  return apiRequest<SubscriptionPlanDto>(interpolateRoutePath(ADMIN_ROUTES.planById, { planId }), {
    method: 'PATCH',
    body: input,
    responseSchema: SubscriptionPlanDtoSchema,
  });
}

export function publishAdminPlan(planId: string): Promise<SubscriptionPlanDto> {
  return apiRequest<SubscriptionPlanDto>(
    interpolateRoutePath(ADMIN_ROUTES.publishPlan, { planId }),
    { method: 'POST', responseSchema: SubscriptionPlanDtoSchema },
  );
}

export function archiveAdminPlan(planId: string): Promise<SubscriptionPlanDto> {
  return apiRequest<SubscriptionPlanDto>(
    interpolateRoutePath(ADMIN_ROUTES.archivePlan, { planId }),
    { method: 'POST', responseSchema: SubscriptionPlanDtoSchema },
  );
}

export function listAdminSubscriptions(
  query?: Partial<AdminListQuery>,
  options?: { signal?: AbortSignal },
): Promise<OwnerSubscriptionListResponse> {
  return apiRequest<OwnerSubscriptionListResponse>(
    buildAdminListPath(ADMIN_ROUTES.subscriptions, query),
    { responseSchema: OwnerSubscriptionListResponseSchema, signal: options?.signal },
  );
}

export function updateAdminOwnerSubscription(
  ownerUserId: string,
  input: AdminUpdateOwnerSubscriptionInput,
): Promise<OwnerSubscriptionDto> {
  return apiRequest<OwnerSubscriptionDto>(
    interpolateRoutePath(ADMIN_ROUTES.ownerSubscription, { ownerUserId }),
    { method: 'PATCH', body: input, responseSchema: OwnerSubscriptionDtoSchema },
  );
}

export function listAdminActivity(
  query?: Partial<AdminListQuery>,
  options?: { signal?: AbortSignal },
): Promise<AdminActivityResponse> {
  return apiRequest<AdminActivityResponse>(buildAdminListPath(ADMIN_ROUTES.activity, query), {
    responseSchema: AdminActivityResponseSchema,
    signal: options?.signal,
  });
}
