import {
  SHOP_ROUTES,
  type AddShopMemberInput,
  type CreateShopInput,
  type PublicShopDto,
  type ShopDetailDto,
  type ShopMemberDto,
  type UpdateShopInput,
} from '@printdesk/contracts';
import { apiRequest, interpolateRoutePath } from '../apiClient';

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
    {
      method: 'DELETE',
    },
  );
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
