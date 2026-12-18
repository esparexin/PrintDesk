import { ADMIN_ROLES, type AdminRole } from '@printdesk/contracts';
import { escapeMongoRegex } from '@printdesk/server-core';
import { Types } from 'mongoose';
import {
  AuditLogModel,
  MembershipModel,
  SessionModel,
  ShopModel,
  UserModel,
  type AuditLogDocument,
  type MembershipDocument,
  type ShopDocument,
} from '../models/index.js';
import { loadAdminUsersById, queryAdminShops, toObjectIds } from './adminQueries.js';
import {
  countMongoActiveSuperAdmins,
  findMongoAdminUser,
  queryAdminUsers,
  updateMongoUserAdminRole,
  updateMongoUserStatus,
  type AdminUserAggregate,
  type AdminUsersRepoQuery,
} from './adminUsers.repo.js';

export type { AdminUserAggregate, AdminUsersRepoQuery };

export interface AdminShopAggregate {
  shopId: string;
  shopName: string;
  shopSlug: string;
  isActive: boolean;
  archivedAt: Date | null;
  ownerUserId: string;
  ownerEmail: string;
  ownerName: string | null;
  ownerActive: boolean;
  staffCount: number;
  createdAt: Date;
}

export interface AdminPlatformCounts {
  totalShops: number;
  activeShops: number;
  totalStaff: number;
  owners: Array<{ ownerUserId: string; firstShopCreatedAt: Date }>;
}

export interface AdminAuditRecord {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  actorEmail: string | null;
  createdAt: Date;
}

export type AdminRepoQuery = { page: number; limit: number; search?: string | undefined };

export interface AdminRepository {
  getPlatformCounts(): Promise<AdminPlatformCounts>;
  listShops(query: AdminRepoQuery): Promise<{ items: AdminShopAggregate[]; total: number }>;
  findShopWithOwner(shopId: string): Promise<AdminShopAggregate | null>;
  updateShopAndOwnerStatus(input: {
    shopId: string;
    isActive?: boolean;
    ownerActive?: boolean;
    now: Date;
  }): Promise<AdminShopAggregate | null>;
  listUsers(query: AdminUsersRepoQuery): Promise<{ items: AdminUserAggregate[]; total: number }>;
  findUserForAdmin(userId: string): Promise<AdminUserAggregate | null>;
  countActiveSuperAdmins(envEmails: readonly string[], excludeId?: string): Promise<number>;
  updateUserStatus(input: {
    userId: string;
    isActive: boolean;
    now: Date;
  }): Promise<AdminUserAggregate | null>;
  updateUserAdminRole(input: {
    userId: string;
    adminRole: AdminRole | null;
  }): Promise<AdminUserAggregate | null>;
  listActivity(query: AdminRepoQuery): Promise<{ items: AdminAuditRecord[]; total: number }>;
}

const ADMIN_AUDIT_TARGET_TYPES = [
  'SUBSCRIPTION_PLAN',
  'OWNER_SUBSCRIPTION',
  'BILLING_PAYMENT',
  'SITE_LEGAL_SETTINGS',
  'USER',
];
const ADMIN_AUDIT_ACTIONS = [
  'ADMIN_SHOP_STATUS_UPDATED',
  'ADMIN_USER_STATUS_UPDATED',
  'ADMIN_USER_ROLE_UPDATED',
  'OWNER_TRIAL_STARTED',
];
const ADMIN_AUDIT_FILTER = {
  $or: [
    { actorScope: 'PLATFORM' },
    { actorRole: { $in: [...ADMIN_ROLES] } },
    { targetType: { $in: ADMIN_AUDIT_TARGET_TYPES } },
    { action: { $in: ADMIN_AUDIT_ACTIONS } },
  ],
};

/** Filters and paginates a pre-loaded list by an optional case-insensitive search term. */
export function filterAndPaginate<T>(
  items: T[],
  query: { page: number; limit: number; search?: string | undefined },
  getFields: (item: T) => Array<string | null | undefined>,
): { items: T[]; total: number } {
  const term = query.search?.trim().toLowerCase() ?? '';
  const filtered = term
    ? items.filter((item) => getFields(item).some((v) => (v ?? '').toLowerCase().includes(term)))
    : items;
  const start = (query.page - 1) * query.limit;
  return { items: filtered.slice(start, start + query.limit), total: filtered.length };
}

/** MongoDB repository for Super Admin platform visibility, shop governance, and audit logs. */
export function createMongoAdminRepository(): AdminRepository {
  async function findShopWithOwner(shopId: string): Promise<AdminShopAggregate | null> {
    if (!Types.ObjectId.isValid(shopId)) return null;
    const { items } = await queryAdminShops({
      matchFilter: { _id: new Types.ObjectId(shopId), deletedAt: null },
      page: 1,
      limit: 1,
    });
    return items[0] ?? null;
  }

  return {
    async getPlatformCounts() {
      const [totalShops, activeShops, totalStaff, ownerMemberships] = await Promise.all([
        ShopModel.countDocuments({ deletedAt: null }),
        ShopModel.countDocuments({ isActive: true, archivedAt: null, deletedAt: null }),
        MembershipModel.countDocuments({ isActive: true, role: 'OPERATOR' }),
        MembershipModel.find({ isActive: true, role: 'OWNER' })
          .select('shopId userId')
          .lean<Array<Pick<MembershipDocument, 'shopId' | 'userId'>>>(),
      ]);
      const shopIds = [...new Set(ownerMemberships.map((m) => m.shopId.toString()))];
      const shops =
        shopIds.length > 0
          ? await ShopModel.find({ _id: { $in: toObjectIds(shopIds) } })
              .select('createdAt')
              .lean<Array<Pick<ShopDocument, '_id' | 'createdAt'>>>()
          : [];
      const createdAtByShop = new Map(shops.map((s) => [s._id.toString(), s.createdAt]));
      const firstByOwner = new Map<string, Date>();
      for (const m of ownerMemberships) {
        const shopCreatedAt = createdAtByShop.get(m.shopId.toString());
        const prev = firstByOwner.get(m.userId.toString());
        if (shopCreatedAt && (!prev || shopCreatedAt < prev))
          firstByOwner.set(m.userId.toString(), shopCreatedAt);
      }
      const owners = [...firstByOwner.entries()].map(([ownerUserId, firstShopCreatedAt]) => ({
        ownerUserId,
        firstShopCreatedAt,
      }));
      return { totalShops, activeShops, totalStaff, owners };
    },

    listShops: (query) =>
      queryAdminShops({
        matchFilter: { deletedAt: null },
        search: query.search,
        page: query.page,
        limit: query.limit,
      }),

    findShopWithOwner,

    async updateShopAndOwnerStatus(input) {
      const current = await findShopWithOwner(input.shopId);
      if (!current) return null;
      if (input.isActive !== undefined) {
        await ShopModel.updateOne(
          { _id: new Types.ObjectId(input.shopId) },
          { $set: { isActive: input.isActive } },
        );
      }
      if (input.ownerActive !== undefined) {
        const ownerId = new Types.ObjectId(current.ownerUserId);
        await UserModel.updateOne({ _id: ownerId }, { $set: { isActive: input.ownerActive } });
        if (!input.ownerActive) {
          await SessionModel.updateMany(
            { userId: ownerId, revokedAt: null },
            { $set: { revokedAt: input.now } },
          );
        }
      }
      return findShopWithOwner(input.shopId);
    },

    listUsers: queryAdminUsers,
    findUserForAdmin: findMongoAdminUser,
    countActiveSuperAdmins: countMongoActiveSuperAdmins,
    updateUserStatus: updateMongoUserStatus,
    updateUserAdminRole: updateMongoUserAdminRole,

    async listActivity(query) {
      const term = query.search?.trim() ?? '';
      let auditFilter: Record<string, unknown> = ADMIN_AUDIT_FILTER;
      if (term) {
        const regex = { $regex: escapeMongoRegex(term), $options: 'i' };
        const matchedUsers = await UserModel.find({ email: regex }).select('_id').limit(500).lean();
        const actorOr = matchedUsers.length
          ? [{ actorUserId: { $in: matchedUsers.map((u) => u._id) } }]
          : [];
        auditFilter = {
          $and: [
            ADMIN_AUDIT_FILTER,
            { $or: [{ action: regex }, { targetType: regex }, { targetId: regex }, ...actorOr] },
          ],
        };
      }
      const skip = (query.page - 1) * query.limit;
      const [total, audits] = await Promise.all([
        AuditLogModel.countDocuments(auditFilter),
        AuditLogModel.find(auditFilter)
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(query.limit)
          .lean<AuditLogDocument[]>(),
      ]);
      const actorIds = [
        ...new Set(audits.map((a) => a.actorUserId?.toString()).filter((v): v is string => !!v)),
      ];
      const userById = await loadAdminUsersById(actorIds);
      return {
        total,
        items: audits.map((a) => ({
          id: a._id.toString(),
          action: a.action,
          targetType: a.targetType,
          targetId: a.targetId ?? null,
          actorEmail: a.actorUserId
            ? (userById.get(a.actorUserId.toString())?.email ?? null)
            : null,
          createdAt: a.createdAt,
        })),
      };
    },
  };
}
