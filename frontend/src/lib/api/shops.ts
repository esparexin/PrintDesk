import {
  AcceptInvitationResponseSchema,
  DeleteShopResponseSchema,
  InitShopLogoUploadResponseSchema,
  PublicShopDtoSchema,
  SHOP_ROUTES,
  ShopActivityResponseSchema,
  ShopDetailDtoSchema,
  ShopMemberListSchema,
  StaffInvitationDtoSchema,
  StaffInvitationListResponseSchema,
  type AcceptInvitationResponse,
  type AcceptStaffInvitationInput,
  type ActivityFilterCategory,
  type AddShopMemberInput,
  type CommitShopLogoInput,
  type CreateShopInput,
  type DeleteShopInput,
  type DeleteShopResponse,
  type InitShopLogoUploadInput,
  type InitShopLogoUploadResponse,
  type PublicShopDto,
  type ShopActivityResponse,
  type ShopDetailDto,
  type ShopMemberDto,
  type StaffInvitationDto,
  type StaffInvitationListResponse,
  type UpdateShopInput,
  type UpdateShopProfileInput,
} from '@printdesk/contracts';
import { apiRequest, interpolateRoutePath } from '../apiClient';
import { uploadGrantBlob } from './orders';

export function createShop(input: CreateShopInput): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(SHOP_ROUTES.create, {
    method: 'POST',
    body: input,
    responseSchema: ShopDetailDtoSchema,
  });
}

export function getShopDetail(
  shopId: string,
  options?: { signal?: AbortSignal },
): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(interpolateRoutePath(SHOP_ROUTES.detail, { shopId }), {
    responseSchema: ShopDetailDtoSchema,
    signal: options?.signal,
    dedupeContext: shopId,
  });
}

export function updateShop(shopId: string, input: UpdateShopInput): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(interpolateRoutePath(SHOP_ROUTES.update, { shopId }), {
    method: 'PATCH',
    body: input,
    responseSchema: ShopDetailDtoSchema,
  });
}

export function deleteShop(shopId: string, input: DeleteShopInput): Promise<DeleteShopResponse> {
  return apiRequest<DeleteShopResponse>(interpolateRoutePath(SHOP_ROUTES.delete, { shopId }), {
    method: 'DELETE',
    body: input,
    responseSchema: DeleteShopResponseSchema,
  });
}

export function updateShopProfile(
  shopId: string,
  input: UpdateShopProfileInput,
): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(interpolateRoutePath(SHOP_ROUTES.profile, { shopId }), {
    method: 'PATCH',
    body: input,
    responseSchema: ShopDetailDtoSchema,
  });
}

export function initShopLogoUpload(
  shopId: string,
  input: InitShopLogoUploadInput,
): Promise<InitShopLogoUploadResponse> {
  return apiRequest<InitShopLogoUploadResponse>(
    interpolateRoutePath(SHOP_ROUTES.logoUploadInit, { shopId }),
    { method: 'POST', body: input, responseSchema: InitShopLogoUploadResponseSchema },
  );
}

export function commitShopLogo(shopId: string, input: CommitShopLogoInput): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(interpolateRoutePath(SHOP_ROUTES.logoCommit, { shopId }), {
    method: 'POST',
    body: input,
    responseSchema: ShopDetailDtoSchema,
  });
}

export function deleteShopLogo(shopId: string): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(interpolateRoutePath(SHOP_ROUTES.logoDelete, { shopId }), {
    method: 'DELETE',
    responseSchema: ShopDetailDtoSchema,
  });
}

/** Executes presigned branding upload and commits validated shop logo metadata. */
export async function uploadShopLogoAsset(
  shopId: string,
  file: File,
  mimeType: InitShopLogoUploadInput['mimeType'],
): Promise<ShopDetailDto> {
  const grant = await initShopLogoUpload(shopId, {
    originalFilename: file.name,
    mimeType,
    sizeBytes: file.size,
  });
  await uploadGrantBlob({ grant, file });
  return commitShopLogo(shopId, {
    stagingId: grant.stagingId,
    stagingKey: grant.stagingKey,
    mimeType,
    originalFilename: file.name,
  });
}

export function addShopMember(shopId: string, input: AddShopMemberInput): Promise<ShopMemberDto[]> {
  return apiRequest<ShopMemberDto[]>(interpolateRoutePath(SHOP_ROUTES.members, { shopId }), {
    method: 'POST',
    body: input,
    responseSchema: ShopMemberListSchema,
  });
}

export function removeShopMember(shopId: string, memberId: string): Promise<ShopMemberDto[]> {
  return apiRequest<ShopMemberDto[]>(
    interpolateRoutePath(SHOP_ROUTES.member, { shopId, memberId }),
    { method: 'DELETE', responseSchema: ShopMemberListSchema },
  );
}

export function listShopInvitations(
  shopId: string,
  options?: { signal?: AbortSignal },
): Promise<StaffInvitationListResponse> {
  return apiRequest<StaffInvitationListResponse>(
    interpolateRoutePath(SHOP_ROUTES.invitations, { shopId }),
    { responseSchema: StaffInvitationListResponseSchema, signal: options?.signal, dedupe: false },
  );
}

export function createShopInvitation(
  shopId: string,
  input: AddShopMemberInput,
): Promise<StaffInvitationDto> {
  return apiRequest<StaffInvitationDto>(interpolateRoutePath(SHOP_ROUTES.invitations, { shopId }), {
    method: 'POST',
    body: input,
    responseSchema: StaffInvitationDtoSchema,
  });
}

export function revokeShopInvitation(
  shopId: string,
  invitationId: string,
): Promise<StaffInvitationListResponse> {
  return apiRequest<StaffInvitationListResponse>(
    interpolateRoutePath(SHOP_ROUTES.invitation, { shopId, invitationId }),
    { method: 'DELETE', responseSchema: StaffInvitationListResponseSchema },
  );
}

export function listMyInvitations(options?: {
  signal?: AbortSignal;
}): Promise<StaffInvitationListResponse> {
  return apiRequest<StaffInvitationListResponse>(SHOP_ROUTES.myInvitations, {
    responseSchema: StaffInvitationListResponseSchema,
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
    responseSchema: AcceptInvitationResponseSchema,
  });
}

export function declineStaffInvitation(invitationId: string): Promise<StaffInvitationListResponse> {
  return apiRequest<StaffInvitationListResponse>(
    interpolateRoutePath(SHOP_ROUTES.declineInvitation, { invitationId }),
    { method: 'POST', body: {}, responseSchema: StaffInvitationListResponseSchema },
  );
}

export function listShopActivity(
  shopId: string,
  options?: {
    limit?: number;
    cursor?: string;
    q?: string;
    category?: ActivityFilterCategory;
    performedBy?: string;
    orderNumber?: string;
    from?: string;
    to?: string;
    signal?: AbortSignal;
  },
): Promise<ShopActivityResponse> {
  const params = new URLSearchParams();
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.cursor) params.set('cursor', options.cursor);
  if (options?.q?.trim()) params.set('q', options.q.trim());
  if (options?.category && options.category !== 'ALL') params.set('category', options.category);
  if (options?.performedBy?.trim()) params.set('performedBy', options.performedBy.trim());
  if (options?.orderNumber?.trim()) params.set('orderNumber', options.orderNumber.trim());
  if (options?.from) params.set('from', options.from);
  if (options?.to) params.set('to', options.to);
  const qs = params.toString();
  const base = interpolateRoutePath(SHOP_ROUTES.activity, { shopId });
  return apiRequest<ShopActivityResponse>(qs ? `${base}?${qs}` : base, {
    responseSchema: ShopActivityResponseSchema,
    signal: options?.signal,
    dedupe: false,
  });
}

export function getPublicShop(
  shopSlug: string,
  options?: { signal?: AbortSignal; retryAttempts?: number },
): Promise<PublicShopDto> {
  return apiRequest<PublicShopDto>(interpolateRoutePath(SHOP_ROUTES.publicBySlug, { shopSlug }), {
    responseSchema: PublicShopDtoSchema,
    signal: options?.signal,
    dedupeContext: `public-shop:${shopSlug}`,
    retryAttempts: options?.retryAttempts ?? 1,
  });
}
