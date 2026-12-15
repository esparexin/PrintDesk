import {
  canRolePerform,
  type PublicShopDto,
  type ShopDetailDto,
  type ShopLogoDto,
  type UserRole,
} from '@printdesk/contracts';
import { createNotFoundError } from '@printdesk/server-core';
import type { ShopLogoRecord, ShopRecord, ShopRepositories } from '../repositories/interfaces.js';
import { resolveShopSubscriptionSummary, type SubscriptionGateRepo } from './subscriptionGate.js';

function toShopLogoDto(logo?: ShopLogoRecord): ShopLogoDto | undefined {
  return logo
    ? {
        assetId: logo.assetId,
        mimeType: logo.mimeType,
        updatedAt: logo.updatedAt.toISOString(),
      }
    : undefined;
}

/** Builds role-redacted ShopDetailDto preserving strict non-nullable optional semantics. */
export async function buildShopDetailDto(
  deps: { shopRepos: ShopRepositories; subscriptionRepos?: SubscriptionGateRepo | undefined },
  shopId: string,
  myRole: UserRole,
  currentTime: Date,
): Promise<ShopDetailDto> {
  const canManageStaff = canRolePerform(myRole, 'canManageStaff');
  const [shop, members] = await Promise.all([
    deps.shopRepos.findShopById(shopId),
    canManageStaff ? deps.shopRepos.listMembersByShopId(shopId) : Promise.resolve([]),
  ]);
  if (!shop) throw createNotFoundError('Shop not found');
  const preloadedOwnerUserId = canManageStaff
    ? members.find((member) => member.role === 'OWNER')?.userId
    : undefined;
  const sub = await resolveShopSubscriptionSummary(
    {
      shopRepos: deps.shopRepos,
      ...(deps.subscriptionRepos ? { subscriptionRepos: deps.subscriptionRepos } : {}),
    },
    shop,
    currentTime,
    preloadedOwnerUserId,
  );
  const visibleSub =
    sub && (canRolePerform(myRole, 'canManageBilling') || sub.status === 'EXPIRED')
      ? sub
      : undefined;
  const logo = toShopLogoDto(shop.logo);
  return {
    id: shop.id,
    name: shop.name,
    slug: shop.slug,
    isActive: shop.isActive,
    archivedAt: shop.archivedAt ? shop.archivedAt.toISOString() : null,
    myRole,
    members,
    ...(visibleSub ? { subscription: visibleSub } : {}),
    ...(shop.profile ? { profile: shop.profile } : {}),
    ...(logo ? { logo } : {}),
    createdAt: shop.createdAt.toISOString(),
  };
}

/** Builds the sanitized update payload and audit action for shop settings/archive updates. */
export function buildShopUpdateMutation(
  patch: {
    name?: string | undefined;
    isActive?: boolean | undefined;
    archived?: boolean | undefined;
  },
  currentTime: Date,
): {
  sanitizedPatch: { name?: string; isActive?: boolean; archivedAt?: Date | null };
  action: 'SHOP_ARCHIVED' | 'SHOP_RESTORED' | 'SHOP_UPDATED';
} {
  const sanitizedPatch: { name?: string; isActive?: boolean; archivedAt?: Date | null } = {};
  if (patch.name !== undefined) sanitizedPatch.name = patch.name;
  if (patch.archived === true) {
    sanitizedPatch.archivedAt = currentTime;
    sanitizedPatch.isActive = false;
  } else if (patch.archived === false) {
    sanitizedPatch.archivedAt = null;
    sanitizedPatch.isActive = patch.isActive ?? true;
  } else if (patch.isActive !== undefined) {
    sanitizedPatch.isActive = patch.isActive;
  }
  const action =
    patch.archived === true
      ? 'SHOP_ARCHIVED'
      : patch.archived === false
        ? 'SHOP_RESTORED'
        : 'SHOP_UPDATED';
  return { sanitizedPatch, action };
}

/** Maps a shop into public-safe storefront metadata (omits owner names and internal fields). */
export function toPublicShopDto(shop: ShopRecord, acceptingOrders: boolean): PublicShopDto {
  const logo = toShopLogoDto(shop.logo);
  return {
    name: shop.name,
    slug: shop.slug,
    isActive: shop.isActive,
    ...(acceptingOrders ? {} : { acceptingOrders: false }),
    ...(logo ? { logo } : {}),
    ...(shop.profile?.contactPhone ? { contactPhone: shop.profile.contactPhone } : {}),
    ...(shop.profile?.whatsappNumber ? { whatsappNumber: shop.profile.whatsappNumber } : {}),
    ...(shop.profile?.businessEmail ? { businessEmail: shop.profile.businessEmail } : {}),
    ...(shop.profile?.address ? { address: shop.profile.address } : {}),
  };
}
