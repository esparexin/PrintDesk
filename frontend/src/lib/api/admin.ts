import {
  ADMIN_ROUTES,
  type AdminActivityResponse,
  type AdminDashboardSummaryDto,
  type AdminListQuery,
  type AdminShopListResponse,
  type AdminShopRowDto,
  type AdminUpdateOwnerSubscriptionInput,
  type AdminUpdateShopStatusInput,
  type AdminUpdateUserRoleInput,
  type AdminUpdateUserStatusInput,
  type AdminUserListResponse,
  type AdminUserRowDto,
  type AdminUsersQuery,
  type CreateSubscriptionPlanInput,
  type OwnerSubscriptionDto,
  type PaginationMeta,
  type SubscriptionPlanDto,
  type SubscriptionPlanListResponse,
  type UpdateSubscriptionPlanInput,
} from '@printdesk/contracts';
import { apiRequest, interpolateRoutePath } from '../apiClient';

export interface OwnerSubscriptionListResponse {
  items: OwnerSubscriptionDto[];
  pagination: PaginationMeta;
}

export function buildAdminListPath(
  base: string,
  query?: Partial<AdminListQuery> & { status?: string | undefined; role?: string | undefined },
): string {
  const params = new URLSearchParams();
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));
  if (query?.search?.trim()) params.set('search', query.search.trim());
  if (query?.status && query.status !== 'ALL') params.set('status', query.status);
  if (query?.role && query.role !== 'ALL') params.set('role', query.role);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function getAdminDashboard(options?: {
  signal?: AbortSignal;
}): Promise<AdminDashboardSummaryDto> {
  return apiRequest<AdminDashboardSummaryDto>(ADMIN_ROUTES.dashboard, {
    signal: options?.signal,
  });
}

export function listAdminShops(
  query?: Partial<AdminListQuery>,
  options?: { signal?: AbortSignal },
): Promise<AdminShopListResponse> {
  return apiRequest<AdminShopListResponse>(buildAdminListPath(ADMIN_ROUTES.shops, query), {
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
  });
}

export function listAdminUsers(
  query?: Partial<AdminUsersQuery>,
  options?: { signal?: AbortSignal },
): Promise<AdminUserListResponse> {
  return apiRequest<AdminUserListResponse>(buildAdminListPath(ADMIN_ROUTES.users, query), {
    signal: options?.signal,
  });
}

export function updateAdminUserStatus(
  userId: string,
  input: AdminUpdateUserStatusInput,
): Promise<AdminUserRowDto> {
  return apiRequest<AdminUserRowDto>(interpolateRoutePath(ADMIN_ROUTES.userStatus, { userId }), {
    method: 'PATCH',
    body: input,
  });
}

export function updateAdminUserRole(
  userId: string,
  input: AdminUpdateUserRoleInput,
): Promise<AdminUserRowDto> {
  return apiRequest<AdminUserRowDto>(interpolateRoutePath(ADMIN_ROUTES.userRole, { userId }), {
    method: 'PATCH',
    body: input,
  });
}

export function listAdminPlans(options?: {
  signal?: AbortSignal;
}): Promise<SubscriptionPlanListResponse> {
  return apiRequest<SubscriptionPlanListResponse>(ADMIN_ROUTES.plans, {
    signal: options?.signal,
  });
}

export function createAdminPlan(input: CreateSubscriptionPlanInput): Promise<SubscriptionPlanDto> {
  return apiRequest<SubscriptionPlanDto>(ADMIN_ROUTES.plans, { method: 'POST', body: input });
}

export function updateAdminPlan(
  planId: string,
  input: UpdateSubscriptionPlanInput,
): Promise<SubscriptionPlanDto> {
  return apiRequest<SubscriptionPlanDto>(interpolateRoutePath(ADMIN_ROUTES.planById, { planId }), {
    method: 'PATCH',
    body: input,
  });
}

export function publishAdminPlan(planId: string): Promise<SubscriptionPlanDto> {
  return apiRequest<SubscriptionPlanDto>(
    interpolateRoutePath(ADMIN_ROUTES.publishPlan, { planId }),
    { method: 'POST' },
  );
}

export function archiveAdminPlan(planId: string): Promise<SubscriptionPlanDto> {
  return apiRequest<SubscriptionPlanDto>(
    interpolateRoutePath(ADMIN_ROUTES.archivePlan, { planId }),
    { method: 'POST' },
  );
}

export function listAdminSubscriptions(
  query?: Partial<AdminListQuery>,
  options?: { signal?: AbortSignal },
): Promise<OwnerSubscriptionListResponse> {
  return apiRequest<OwnerSubscriptionListResponse>(
    buildAdminListPath(ADMIN_ROUTES.subscriptions, query),
    { signal: options?.signal },
  );
}

export function updateAdminOwnerSubscription(
  ownerUserId: string,
  input: AdminUpdateOwnerSubscriptionInput,
): Promise<OwnerSubscriptionDto> {
  return apiRequest<OwnerSubscriptionDto>(
    interpolateRoutePath(ADMIN_ROUTES.ownerSubscription, { ownerUserId }),
    { method: 'PATCH', body: input },
  );
}

export function listAdminActivity(
  query?: Partial<AdminListQuery>,
  options?: { signal?: AbortSignal },
): Promise<AdminActivityResponse> {
  return apiRequest<AdminActivityResponse>(buildAdminListPath(ADMIN_ROUTES.activity, query), {
    signal: options?.signal,
  });
}
