import {
  AddShopMemberSchema,
  canInviteOrPromoteRole,
  canRegisterOwnedShop,
  canRolePerform,
  CreateShopSchema,
  ShopActivityQuerySchema,
  ShopSlugSchema,
  UpdateShopSchema,
  type MembershipSummaryDto,
  type PublicShopDto,
  type ShopActivityResponse,
  type ShopDetailDto,
  type ShopMemberDto,
  type UserRole,
} from '@printdesk/contracts';
import { createConflictError, createNotFoundError, parseWithSchema } from '@printdesk/server-core';
import type {
  AuthRepositories,
  ShopActivityRepositories,
  ShopRepositories,
} from '../repositories/interfaces.js';
import {
  requireOwnedShop,
  requireShopCapability,
  requireShopMembershipRole,
  resolveNewShopSlug,
} from './shopAuthz.js';
import { resolveShopSubscriptionSummary, type SubscriptionGateRepo } from './subscriptionGate.js';

export interface ShopServiceDeps {
  shopRepos: ShopRepositories;
  activityRepos?: ShopActivityRepositories;
  subscriptionRepos?: SubscriptionGateRepo;
  authRepos: Pick<
    AuthRepositories,
    'findOrCreateUserByEmail' | 'findUserByEmail' | 'updateSessionActiveShop' | 'recordAudit'
  >;
  now?: () => Date;
}

export interface ShopService {
  createShop(actorUserId: string, rawInput: unknown, sessionId?: string): Promise<ShopDetailDto>;
  listMyShops(actorUserId: string): Promise<MembershipSummaryDto[]>;
  getShopDetail(shopId: string, actorUserId: string): Promise<ShopDetailDto>;
  updateShop(shopId: string, actorUserId: string, rawInput: unknown): Promise<ShopDetailDto>;
  addMember(shopId: string, actorUserId: string, rawInput: unknown): Promise<ShopMemberDto[]>;
  removeMember(shopId: string, actorUserId: string, memberId: string): Promise<ShopMemberDto[]>;
  listActivity(
    shopId: string,
    actorUserId: string,
    rawQuery: unknown,
  ): Promise<ShopActivityResponse>;
  getPublicShopBySlug(rawSlug: string): Promise<PublicShopDto>;
}

/**
 * Creates shop registration, membership, role authorization, and public slug resolution services.
 */
export function createShopService(deps: ShopServiceDeps): ShopService {
  const now = deps.now ?? (() => new Date());
  const audit = (
    shopId: string,
    actorUserId: string,
    action: string,
    targetType: string,
    targetId: string,
  ) => deps.authRepos.recordAudit({ shopId, actorUserId, action, targetType, targetId });

  async function buildShopDetail(shopId: string, myRole: UserRole): Promise<ShopDetailDto> {
    const shop = await deps.shopRepos.findShopById(shopId);
    if (!shop) {
      throw createNotFoundError('Shop not found');
    }
    const members = canRolePerform(myRole, 'canManageStaff')
      ? await deps.shopRepos.listMembersByShopId(shopId)
      : [];
    const sub = await resolveShopSubscriptionSummary(deps, shop, now());
    const visibleSub =
      sub && (canRolePerform(myRole, 'canManageBilling') || sub.status === 'EXPIRED')
        ? sub
        : undefined;
    return {
      id: shop.id,
      name: shop.name,
      slug: shop.slug,
      isActive: shop.isActive,
      archivedAt: shop.archivedAt ? shop.archivedAt.toISOString() : null,
      myRole,
      members,
      ...(visibleSub ? { subscription: visibleSub } : {}),
      createdAt: shop.createdAt.toISOString(),
    };
  }

  return {
    async createShop(actorUserId, rawInput, sessionId) {
      const input = parseWithSchema(CreateShopSchema, rawInput);
      const memberships = await deps.shopRepos.listMembershipsForUser(actorUserId);
      if (!canRegisterOwnedShop(memberships)) {
        throw createConflictError(
          'Additional shop registration is currently unavailable. Each account can own one shop in V1.',
        );
      }
      const slug = await resolveNewShopSlug(deps.shopRepos, input.name, input.slug);

      const created = await deps.shopRepos.createShopWithOwner({
        name: input.name,
        slug,
        ownerUserId: actorUserId,
      });

      if (deps.subscriptionRepos) {
        await deps.subscriptionRepos.ensureTrialForOwner(actorUserId, now());
        await deps.authRepos.recordAudit({
          shopId: created.id,
          actorUserId,
          actorRole: 'SYSTEM',
          action: 'OWNER_TRIAL_STARTED',
          targetType: 'OWNER_SUBSCRIPTION',
          targetId: actorUserId,
        });
      }

      if (sessionId) {
        await deps.authRepos.updateSessionActiveShop(sessionId, created.id);
      }

      await audit(created.id, actorUserId, 'SHOP_CREATED', 'SHOP', created.id);

      return buildShopDetail(created.id, 'OWNER');
    },

    listMyShops(actorUserId) {
      return deps.shopRepos.listMembershipsForUser(actorUserId);
    },

    async getShopDetail(shopId, actorUserId) {
      const role = await requireShopMembershipRole(deps.shopRepos, shopId, actorUserId);
      return buildShopDetail(shopId, role);
    },

    async updateShop(shopId, actorUserId, rawInput) {
      const current = await requireOwnedShop(deps.shopRepos, shopId, actorUserId);
      const patch = parseWithSchema(UpdateShopSchema, rawInput);
      if (current.archivedAt && patch.archived !== false) {
        throw createConflictError('Restore the archived shop before modifying settings');
      }
      const sanitizedPatch: { name?: string; isActive?: boolean; archivedAt?: Date | null } = {};
      if (patch.name !== undefined) sanitizedPatch.name = patch.name;
      if (patch.archived === true) {
        sanitizedPatch.archivedAt = now();
        sanitizedPatch.isActive = false;
      } else if (patch.archived === false) {
        sanitizedPatch.archivedAt = null;
        sanitizedPatch.isActive = patch.isActive ?? true;
      } else if (patch.isActive !== undefined) {
        sanitizedPatch.isActive = patch.isActive;
      }
      const updated = await deps.shopRepos.updateShopById(shopId, sanitizedPatch);
      if (!updated) throw createNotFoundError('Shop not found');
      const action =
        patch.archived === true
          ? 'SHOP_ARCHIVED'
          : patch.archived === false
            ? 'SHOP_RESTORED'
            : 'SHOP_UPDATED';
      await audit(shopId, actorUserId, action, 'SHOP', shopId);
      return buildShopDetail(shopId, 'OWNER');
    },

    async addMember(shopId, actorUserId, rawInput) {
      const shop = await requireOwnedShop(deps.shopRepos, shopId, actorUserId);
      if (shop.archivedAt) {
        throw createConflictError('Restore the archived shop before managing members');
      }

      const input = parseWithSchema(AddShopMemberSchema, rawInput);
      const targetUser = await deps.authRepos.findUserByEmail(input.email);
      const existing = targetUser
        ? await deps.shopRepos.findMembership(shopId, targetUser.id)
        : null;
      if (!targetUser || !existing || !existing.isActive) {
        throw createConflictError(
          'New team members must be invited by email and accept before joining',
        );
      }
      if (existing.role !== 'OWNER' && !canInviteOrPromoteRole(input.role)) {
        throw createConflictError('Additional staff must use the OPERATOR role in V1');
      }
      if (
        existing.role === 'OWNER' &&
        input.role !== 'OWNER' &&
        (await deps.shopRepos.countActiveOwners(shopId)) <= 1
      ) {
        throw createConflictError('Cannot demote the last shop owner');
      }
      const member = await deps.shopRepos.upsertMembership({
        shopId,
        userId: targetUser.id,
        role: input.role,
      });
      await audit(shopId, actorUserId, 'SHOP_MEMBER_ROLE_UPDATED', 'MEMBERSHIP', member.id);
      return deps.shopRepos.listMembersByShopId(shopId);
    },

    async removeMember(shopId, actorUserId, memberId) {
      await requireShopCapability(deps.shopRepos, shopId, actorUserId, 'canManageStaff');
      const target = await deps.shopRepos.findMembershipById(shopId, memberId);
      if (!target || !target.isActive) throw createNotFoundError('Membership not found');
      if (target.role === 'OWNER' && (await deps.shopRepos.countActiveOwners(shopId)) <= 1) {
        throw createConflictError('Cannot remove the last shop owner');
      }
      if (!(await deps.shopRepos.removeMembershipById(shopId, memberId))) {
        throw createNotFoundError('Membership not found');
      }
      await deps.shopRepos.clearActiveShopOnSessions(target.userId, shopId);
      await audit(shopId, actorUserId, 'SHOP_MEMBER_REMOVED', 'MEMBERSHIP', memberId);
      return deps.shopRepos.listMembersByShopId(shopId);
    },

    async listActivity(shopId, actorUserId, rawQuery) {
      await requireShopCapability(deps.shopRepos, shopId, actorUserId, 'canViewShopActivity');
      const query = parseWithSchema(ShopActivityQuerySchema, rawQuery);
      if (!deps.activityRepos) return { items: [], nextCursor: null };
      return deps.activityRepos.listShopActivity(shopId, {
        limit: query.limit,
        ...(query.cursor ? { cursor: query.cursor } : {}),
      });
    },

    async getPublicShopBySlug(rawSlug) {
      const parsed = ShopSlugSchema.safeParse(rawSlug);
      if (!parsed.success) throw createNotFoundError('Shop not found');
      const shop = await deps.shopRepos.findShopBySlug(parsed.data);
      if (!shop) throw createNotFoundError('Shop not found');
      const subscription = await resolveShopSubscriptionSummary(deps, shop, now());
      const acceptingOrders = shop.isActive && (!subscription || subscription.acceptingOrders);
      return {
        name: shop.name,
        slug: shop.slug,
        isActive: shop.isActive,
        ...(acceptingOrders ? {} : { acceptingOrders: false }),
      };
    },
  };
}
