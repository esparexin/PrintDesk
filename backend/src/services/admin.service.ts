import {
  AdminListQuerySchema,
  AdminUpdateShopStatusSchema,
  createPaginationMeta,
  hasPlatformPermission,
  resolveEffectiveOwnerSubscriptionStatus,
  type AdminActivityResponse,
  type AdminDashboardSummaryDto,
  type AdminRole,
  type AdminShopListResponse,
  type AdminShopRowDto,
  type AdminUserListResponse,
  type AdminUserRowDto,
  type OwnerSubscriptionDto,
  type PlatformAccessDto,
  type SubscriptionPlanDto,
  type SubscriptionPlanListResponse,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  parseWithSchema,
  type OwnerSubscriptionRepository,
  type SubscriptionPlanRepository,
} from '@printdesk/server-core';
import type { AdminRepository } from '../repositories/admin.repo.js';
import type { AuthRepositories } from '../repositories/interfaces.js';
import type { PlatformRbacRepository } from '../repositories/platformRbac.types.js';
import {
  ensureOwnerSubsByIds,
  recordPlatformAudit,
  toAdminActivityItem,
  toAdminShopRow,
} from './adminMappers.js';
import { createAdminPlanAndSubscriptionActions } from './adminSubscriptionActions.js';
import { createAdminUsersActions } from './adminUsersActions.js';
import { assertNotPlatformAdminAccount } from './shopAuthz.js';

export interface AdminServiceDeps {
  adminRepos: AdminRepository;
  planRepos: SubscriptionPlanRepository;
  subscriptionRepos: OwnerSubscriptionRepository;
  authRepos: Pick<AuthRepositories, 'findUserById' | 'recordAudit'>;
  platformRbacRepos?: Pick<
    PlatformRbacRepository,
    'hasAnyPlatformAccess' | 'hasActiveShopMembership'
  >;
  envSuperAdminEmails?: readonly string[];
  isSuperAdminEmail?: (email: string) => boolean;
  now?: () => Date;
}

export interface AdminService {
  getDashboard(): Promise<AdminDashboardSummaryDto>;
  listShops(rawQuery: unknown): Promise<AdminShopListResponse>;
  updateShopStatus(
    shopId: string,
    actorUserId: string,
    rawInput: unknown,
    actorAccess?: PlatformAccessDto,
  ): Promise<AdminShopRowDto>;
  listUsers(rawQuery: unknown): Promise<AdminUserListResponse>;
  updateUserStatus(
    userId: string,
    actorUserId: string,
    rawInput: unknown,
    actorRole?: AdminRole,
  ): Promise<AdminUserRowDto>;
  updateUserAdminRole(
    userId: string,
    actorUserId: string,
    rawInput: unknown,
    actorRole?: AdminRole,
  ): Promise<AdminUserRowDto>;
  listPlans(): Promise<SubscriptionPlanListResponse>;
  createPlan(
    actorUserId: string,
    rawInput: unknown,
    actorRoleKey?: string,
  ): Promise<SubscriptionPlanDto>;
  updatePlan(
    planId: string,
    actorUserId: string,
    rawInput: unknown,
    actorRoleKey?: string,
  ): Promise<SubscriptionPlanDto>;
  publishPlan(
    planId: string,
    actorUserId: string,
    actorRoleKey?: string,
  ): Promise<SubscriptionPlanDto>;
  archivePlan(
    planId: string,
    actorUserId: string,
    actorRoleKey?: string,
  ): Promise<SubscriptionPlanDto>;
  listSubscriptions(rawQuery: unknown): Promise<{
    items: OwnerSubscriptionDto[];
    pagination: ReturnType<typeof createPaginationMeta>;
  }>;
  updateOwnerSubscription(
    ownerUserId: string,
    actorUserId: string,
    rawInput: unknown,
    actorRoleKey?: string,
  ): Promise<OwnerSubscriptionDto>;
  listActivity(rawQuery: unknown): Promise<AdminActivityResponse>;
}

/**
 * Super Admin platform dashboard, shop governance, plan management, and subscription service.
 */
export function createAdminService(deps: AdminServiceDeps): AdminService {
  const now = deps.now ?? (() => new Date());
  const planActions = createAdminPlanAndSubscriptionActions({
    adminRepos: deps.adminRepos,
    planRepos: deps.planRepos,
    subscriptionRepos: deps.subscriptionRepos,
    authRepos: deps.authRepos,
    now,
  });
  const userActions = createAdminUsersActions({
    adminRepos: deps.adminRepos,
    authRepos: deps.authRepos,
    ...(deps.platformRbacRepos ? { platformRbacRepos: deps.platformRbacRepos } : {}),
    envSuperAdminEmails: deps.envSuperAdminEmails ?? [],
    now,
  });

  return {
    async getDashboard() {
      const currentTime = now();
      const [counts, publishedPlans] = await Promise.all([
        deps.adminRepos.getPlatformCounts(),
        deps.planRepos.listPublished(),
      ]);
      const subsByOwner = await ensureOwnerSubsByIds(deps.subscriptionRepos, counts.owners);
      let trialSubscriptions = 0;
      let activeSubscriptions = 0;
      let expiredSubscriptions = 0;
      for (const owner of counts.owners) {
        const sub = subsByOwner.get(owner.ownerUserId);
        if (!sub) continue;
        const effective = resolveEffectiveOwnerSubscriptionStatus(sub, currentTime.getTime());
        if (effective === 'TRIAL') trialSubscriptions += 1;
        else if (effective === 'ACTIVE') activeSubscriptions += 1;
        else expiredSubscriptions += 1;
      }
      return {
        totalOwners: counts.owners.length,
        totalShops: counts.totalShops,
        activeShops: counts.activeShops,
        totalStaff: counts.totalStaff,
        trialSubscriptions,
        activeSubscriptions,
        expiredSubscriptions,
        publishedPlans: publishedPlans.length,
      };
    },

    async listShops(rawQuery) {
      const query = parseWithSchema(AdminListQuerySchema, rawQuery);
      const currentTime = now();
      const { items, total } = await deps.adminRepos.listShops({
        page: query.page,
        limit: query.limit,
        ...(query.search ? { search: query.search } : {}),
      });
      const subsByOwner = await ensureOwnerSubsByIds(
        deps.subscriptionRepos,
        items.map((row) => ({ ownerUserId: row.ownerUserId, firstShopCreatedAt: row.createdAt })),
      );
      return {
        items: items.map((row) => {
          const sub = subsByOwner.get(row.ownerUserId);
          if (!sub) throw createNotFoundError('Owner subscription not found');
          return toAdminShopRow(row, sub, currentTime.getTime());
        }),
        pagination: createPaginationMeta(query.page, query.limit, total),
      };
    },

    async updateShopStatus(shopId, actorUserId, rawInput, actorAccess) {
      const input = parseWithSchema(AdminUpdateShopStatusSchema, rawInput);
      if (
        input.ownerActive !== undefined &&
        actorAccess &&
        !hasPlatformPermission(actorAccess, 'platform.owners.manage_status')
      ) {
        throw createForbiddenError('Shop owner suspension permission required');
      }
      const current = await deps.adminRepos.findShopWithOwner(shopId);
      if (!current) throw createNotFoundError('Shop not found');
      if (current.ownerUserId === actorUserId && input.ownerActive === false) {
        throw createConflictError('Cannot deactivate your own Super Admin account');
      }
      if (input.ownerActive !== undefined) {
        await assertNotPlatformAdminAccount(
          deps.platformRbacRepos,
          current.ownerUserId,
          deps.isSuperAdminEmail,
          'Platform RBAC accounts cannot be suspended via shop controls',
        );
      }
      const currentTime = now();
      const updated = await deps.adminRepos.updateShopAndOwnerStatus({
        shopId,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.ownerActive !== undefined ? { ownerActive: input.ownerActive } : {}),
        now: currentTime,
      });
      if (!updated) throw createNotFoundError('Shop not found');
      const subsByOwner = await ensureOwnerSubsByIds(deps.subscriptionRepos, [
        { ownerUserId: updated.ownerUserId, firstShopCreatedAt: updated.createdAt },
      ]);
      const sub = subsByOwner.get(updated.ownerUserId);
      if (!sub) throw createNotFoundError('Owner subscription not found');
      await recordPlatformAudit(
        deps.authRepos,
        actorUserId,
        'ADMIN_SHOP_STATUS_UPDATED',
        'SHOP',
        updated.shopId,
        updated.shopId,
        actorAccess?.roleKey ?? 'SUPER_ADMIN',
      );
      return toAdminShopRow(updated, sub, currentTime.getTime());
    },

    ...userActions,
    ...planActions,

    async listActivity(rawQuery) {
      const query = parseWithSchema(AdminListQuerySchema, rawQuery);
      const { items, total } = await deps.adminRepos.listActivity({
        page: query.page,
        limit: query.limit,
        ...(query.search ? { search: query.search } : {}),
      });
      return {
        items: items.map(toAdminActivityItem),
        pagination: createPaginationMeta(query.page, query.limit, total),
      };
    },
  };
}
