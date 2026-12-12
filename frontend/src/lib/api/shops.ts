import {
  SHOP_ROUTES,
  type AddShopMemberInput,
  type CreateShopInput,
  type PublicShopDto,
  type ShopDetailDto,
  type ShopMemberDto,
  type UpdateShopInput,
} from '@printdesk/contracts';
import { apiRequest } from '../apiClient';

function buildShopPath(template: string, params: Record<string, string>): string {
  let resolved = template;
  for (const [key, value] of Object.entries(params)) {
    resolved = resolved.replace(`:${key}`, encodeURIComponent(value));
  }
  return resolved;
}

export function createShop(input: CreateShopInput): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(SHOP_ROUTES.create, {
    method: 'POST',
    body: input,
  });
}

export function getShopDetail(
  shopId: string,
  options?: { signal?: AbortSignal },
): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(buildShopPath(SHOP_ROUTES.detail, { shopId }), {
    signal: options?.signal,
    dedupeContext: shopId,
  });
}

export function updateShop(shopId: string, input: UpdateShopInput): Promise<ShopDetailDto> {
  return apiRequest<ShopDetailDto>(buildShopPath(SHOP_ROUTES.update, { shopId }), {
    method: 'PATCH',
    body: input,
  });
}

export function addShopMember(shopId: string, input: AddShopMemberInput): Promise<ShopMemberDto[]> {
  return apiRequest<ShopMemberDto[]>(buildShopPath(SHOP_ROUTES.members, { shopId }), {
    method: 'POST',
    body: input,
  });
}

export function removeShopMember(shopId: string, memberId: string): Promise<ShopMemberDto[]> {
  return apiRequest<ShopMemberDto[]>(buildShopPath(SHOP_ROUTES.member, { shopId, memberId }), {
    method: 'DELETE',
  });
}

export function getPublicShop(
  shopSlug: string,
  options?: { signal?: AbortSignal },
): Promise<PublicShopDto> {
  return apiRequest<PublicShopDto>(buildShopPath(SHOP_ROUTES.publicBySlug, { shopSlug }), {
    signal: options?.signal,
    dedupeContext: `public-shop:${shopSlug}`,
  });
}
