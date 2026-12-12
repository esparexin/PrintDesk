import {
  AddShopMemberSchema,
  CreateShopSchema,
  ShopSlugSchema,
  UpdateShopSchema,
  type MembershipSummaryDto,
  type PublicShopDto,
  type ShopDetailDto,
  type ShopMemberDto,
  type UserRole,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  generateOpaqueToken,
  parseWithSchema,
} from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';

export interface ShopServiceDeps {
  shopRepos: ShopRepositories;
  authRepos: Pick<
    AuthRepositories,
    'findOrCreateUserByEmail' | 'updateSessionActiveShop' | 'recordAudit'
  >;
}

export interface ShopService {
  createShop(actorUserId: string, rawInput: unknown, sessionId?: string): Promise<ShopDetailDto>;
  listMyShops(actorUserId: string): Promise<MembershipSummaryDto[]>;
  getShopDetail(shopId: string, actorUserId: string): Promise<ShopDetailDto>;
  updateShop(shopId: string, actorUserId: string, rawInput: unknown): Promise<ShopDetailDto>;
  addMember(shopId: string, actorUserId: string, rawInput: unknown): Promise<ShopMemberDto[]>;
  removeMember(shopId: string, actorUserId: string, memberId: string): Promise<ShopMemberDto[]>;
  getPublicShopBySlug(rawSlug: string): Promise<PublicShopDto>;
}

function slugifyShopName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.length >= 2 ? base.slice(0, 56) : 'print-shop';
}

function randomSlugSuffix(): string {
  return (
    generateOpaqueToken(4)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 4) || 'shop'
  );
}

/**
 * Creates shop registration, membership, role authorization, and public slug resolution services.
 */
export function createShopService(deps: ShopServiceDeps): ShopService {
  async function requireMembershipAndRole(
    shopId: string,
    actorUserId: string,
    requiredRole?: UserRole,
  ): Promise<UserRole> {
    const membership = await deps.shopRepos.findMembership(shopId, actorUserId);
    if (!membership || !membership.isActive) {
      throw createForbiddenError('Shop membership required');
    }
    if (requiredRole && membership.role !== requiredRole) {
      throw createForbiddenError('Owner permission required');
    }
    return membership.role;
  }

  async function buildShopDetail(shopId: string, myRole: UserRole): Promise<ShopDetailDto> {
    const shop = await deps.shopRepos.findShopById(shopId);
    if (!shop) {
      throw createNotFoundError('Shop not found');
    }
    const members = await deps.shopRepos.listMembersByShopId(shopId);
    return {
      id: shop.id,
      name: shop.name,
      slug: shop.slug,
      isActive: shop.isActive,
      myRole,
      members,
      createdAt: shop.createdAt.toISOString(),
    };
  }

  return {
    async createShop(actorUserId, rawInput, sessionId) {
      const input = parseWithSchema(CreateShopSchema, rawInput);
      let slug: string;
      if (input.slug) {
        slug = input.slug;
      } else {
        const candidate = slugifyShopName(input.name);
        const existing = await deps.shopRepos.findShopBySlug(candidate);
        slug = existing ? `${candidate}-${randomSlugSuffix()}` : candidate;
      }

      const created = await deps.shopRepos.createShopWithOwner({
        name: input.name,
        slug,
        ownerUserId: actorUserId,
      });

      if (sessionId) {
        await deps.authRepos.updateSessionActiveShop(sessionId, created.id);
      }

      await deps.authRepos.recordAudit({
        shopId: created.id,
        actorUserId,
        action: 'SHOP_CREATED',
        targetType: 'SHOP',
        targetId: created.id,
      });

      return buildShopDetail(created.id, 'OWNER');
    },

    listMyShops(actorUserId) {
      return deps.shopRepos.listMembershipsForUser(actorUserId);
    },

    async getShopDetail(shopId, actorUserId) {
      const role = await requireMembershipAndRole(shopId, actorUserId);
      return buildShopDetail(shopId, role);
    },

    async updateShop(shopId, actorUserId, rawInput) {
      await requireMembershipAndRole(shopId, actorUserId, 'OWNER');
      const patch = parseWithSchema(UpdateShopSchema, rawInput);
      const sanitizedPatch: { name?: string; isActive?: boolean } = {};
      if (patch.name !== undefined) {
        sanitizedPatch.name = patch.name;
      }
      if (patch.isActive !== undefined) {
        sanitizedPatch.isActive = patch.isActive;
      }
      const updated = await deps.shopRepos.updateShopById(shopId, sanitizedPatch);
      if (!updated) {
        throw createNotFoundError('Shop not found');
      }

      await deps.authRepos.recordAudit({
        shopId,
        actorUserId,
        action: 'SHOP_UPDATED',
        targetType: 'SHOP',
        targetId: shopId,
      });

      return buildShopDetail(shopId, 'OWNER');
    },

    async addMember(shopId, actorUserId, rawInput) {
      await requireMembershipAndRole(shopId, actorUserId, 'OWNER');
      const shop = await deps.shopRepos.findShopById(shopId);
      if (!shop) {
        throw createNotFoundError('Shop not found');
      }

      const input = parseWithSchema(AddShopMemberSchema, rawInput);
      const targetUser = await deps.authRepos.findOrCreateUserByEmail(input.email);
      const existing = await deps.shopRepos.findMembership(shopId, targetUser.id);

      if (existing && existing.role === 'OWNER' && input.role !== 'OWNER') {
        const ownerCount = await deps.shopRepos.countActiveOwners(shopId);
        if (ownerCount <= 1) {
          throw createConflictError('Cannot demote the last shop owner');
        }
      }

      const member = await deps.shopRepos.upsertMembership({
        shopId,
        userId: targetUser.id,
        role: input.role,
      });

      await deps.authRepos.recordAudit({
        shopId,
        actorUserId,
        action: 'SHOP_MEMBER_UPSERTED',
        targetType: 'MEMBERSHIP',
        targetId: member.id,
      });

      return deps.shopRepos.listMembersByShopId(shopId);
    },

    async removeMember(shopId, actorUserId, memberId) {
      await requireMembershipAndRole(shopId, actorUserId, 'OWNER');
      const target = await deps.shopRepos.findMembershipById(shopId, memberId);
      if (!target || !target.isActive) {
        throw createNotFoundError('Membership not found');
      }

      if (target.role === 'OWNER') {
        const ownerCount = await deps.shopRepos.countActiveOwners(shopId);
        if (ownerCount <= 1) {
          throw createConflictError('Cannot remove the last shop owner');
        }
      }

      const removed = await deps.shopRepos.removeMembershipById(shopId, memberId);
      if (!removed) {
        throw createNotFoundError('Membership not found');
      }

      await deps.shopRepos.clearActiveShopOnSessions(target.userId, shopId);

      await deps.authRepos.recordAudit({
        shopId,
        actorUserId,
        action: 'SHOP_MEMBER_REMOVED',
        targetType: 'MEMBERSHIP',
        targetId: memberId,
      });

      return deps.shopRepos.listMembersByShopId(shopId);
    },

    async getPublicShopBySlug(rawSlug) {
      const parsed = ShopSlugSchema.safeParse(rawSlug);
      if (!parsed.success) {
        throw createNotFoundError('Shop not found');
      }
      const shop = await deps.shopRepos.findShopBySlug(parsed.data);
      if (!shop) {
        throw createNotFoundError('Shop not found');
      }
      return {
        name: shop.name,
        slug: shop.slug,
        isActive: shop.isActive,
      };
    },
  };
}
