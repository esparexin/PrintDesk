import {
  SHOP_ROUTES,
  type AcceptInvitationResponse,
  type AcceptStaffInvitationInput,
  type AddShopMemberInput,
  type CreateShopInput,
  type PublicShopDto,
  type ShopActivityResponse,
  type ShopDetailDto,
  type ShopMemberDto,
  type StaffInvitationDto,
  type StaffInvitationListResponse,
  type UpdateShopInput,
} from '@printdesk/contracts';
import { apiRequest, interpolateRoutePath } from '../apiClient';

export function createShop(input: CreateShopInput): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(SHOP_ROUTES.create, { method: 'POST', body: input });
}

export function getShopDetail(
  shopId: string,
  options?: { signal?: AbortSignal },
): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(interpolateRoutePath(SHOP_ROUTES.detail, { shopId }), {
    signal: options?.signal,
    dedupeContext: shopId,
  });
}

export function updateShop(shopId: string, input: UpdateShopInput): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(interpolateRoutePath(SHOP_ROUTES.update, { shopId }), {
    method: 'PATCH',
    body: input,
  });
}

export function addShopMember(shopId: string, input: AddShopMemberInput): Promise<ShopMemberDto[]> {
  return apiRequest<ShopMemberDto[]>(interpolateRoutePath(SHOP_ROUTES.members, { shopId }), {
    method: 'POST',
    body: input,
  });
}

export function removeShopMember(shopId: string, memberId: string): Promise<ShopMemberDto[]> {
  return apiRequest<ShopMemberDto[]>(
    interpolateRoutePath(SHOP_ROUTES.member, { shopId, memberId }),
    { method: 'DELETE' },
  );
}

export function listShopInvitations(
  shopId: string,
  options?: { signal?: AbortSignal },
): Promise<StaffInvitationListResponse> {
  return apiRequest<StaffInvitationListResponse>(
    interpolateRoutePath(SHOP_ROUTES.invitations, { shopId }),
    { signal: options?.signal, dedupe: false },
  );
}

export function createShopInvitation(
  shopId: string,
  input: AddShopMemberInput,
): Promise<StaffInvitationDto> {
  return apiRequest<StaffInvitationDto>(interpolateRoutePath(SHOP_ROUTES.invitations, { shopId }), {
    method: 'POST',
    body: input,
  });
}

export function revokeShopInvitation(
  shopId: string,
  invitationId: string,
): Promise<StaffInvitationListResponse> {
  return apiRequest<StaffInvitationListResponse>(
    interpolateRoutePath(SHOP_ROUTES.invitation, { shopId, invitationId }),
    { method: 'DELETE' },
  );
}

export function listMyInvitations(options?: {
  signal?: AbortSignal;
}): Promise<StaffInvitationListResponse> {
  return apiRequest<StaffInvitationListResponse>(SHOP_ROUTES.myInvitations, {
    signal: options?.signal,
    dedupe: false,
  });
}

export function acceptStaffInvitation(
  input: AcceptStaffInvitationInput,
): Promise<AcceptInvitationResponse> {
  return apiRequest<AcceptInvitationResponse>(SHOP_ROUTES.acceptInvitation, {
    method: 'POST',
    body: input,
  });
}

export function declineStaffInvitation(invitationId: string): Promise<StaffInvitationListResponse> {
  return apiRequest<StaffInvitationListResponse>(
    interpolateRoutePath(SHOP_ROUTES.declineInvitation, { invitationId }),
    { method: 'POST', body: {} },
  );
}

export function listShopActivity(
  shopId: string,
  options?: { limit?: number; cursor?: string; signal?: AbortSignal },
): Promise<ShopActivityResponse> {
  const params = new URLSearchParams();
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.cursor) params.set('cursor', options.cursor);
  const qs = params.toString();
  const base = interpolateRoutePath(SHOP_ROUTES.activity, { shopId });
  return apiRequest<ShopActivityResponse>(qs ? `${base}?${qs}` : base, {
    signal: options?.signal,
    dedupe: false,
  });
}

export function getPublicShop(
  shopSlug: string,
  options?: { signal?: AbortSignal },
): Promise<PublicShopDto> {
  return apiRequest<PublicShopDto>(interpolateRoutePath(SHOP_ROUTES.publicBySlug, { shopSlug }), {
    signal: options?.signal,
    dedupeContext: `public-shop:${shopSlug}`,
  });
}
