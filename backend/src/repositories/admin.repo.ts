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
  type UserDocument,
} from '../models/index.js';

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
  listActivity(query: AdminRepoQuery): Promise<{ items: AdminAuditRecord[]; total: number }>;
}

const ADMIN_AUDIT_FILTER = {
  $or: [
    { actorRole: 'SUPER_ADMIN' },
    {
      targetType: {
        $in: ['SUBSCRIPTION_PLAN', 'OWNER_SUBSCRIPTION', 'BILLING_PAYMENT', 'SITE_LEGAL_SETTINGS'],
      },
    },
    { action: { $in: ['ADMIN_SHOP_STATUS_UPDATED', 'OWNER_TRIAL_STARTED'] } },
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

const toObjectIds = (ids: string[]) => ids.map((id) => new Types.ObjectId(id));

async function loadUsersById(
  ids: string[],
): Promise<Map<string, Pick<UserDocument, '_id' | 'email' | 'name' | 'isActive'>>> {
  if (ids.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: toObjectIds(ids) } })
    .select('email name isActive')
    .lean<Array<Pick<UserDocument, '_id' | 'email' | 'name' | 'isActive'>>>();
  return new Map(users.map((u) => [u._id.toString(), u]));
}

async function buildShopAggregates(shops: ShopDocument[]): Promise<AdminShopAggregate[]> {
  if (shops.length === 0) return [];
  const memberships = await MembershipModel.find({
    shopId: { $in: shops.map((s) => s._id) },
    role: { $in: ['OWNER', 'OPERATOR'] },
  })
    .select('shopId userId role isActive')
    .lean<Array<Pick<MembershipDocument, 'shopId' | 'userId' | 'role' | 'isActive'>>>();

  const ownerByShop = new Map<string, string>();
  const staffCountByShop = new Map<string, number>();
  for (const m of memberships) {
    const shopId = m.shopId.toString();
    if (m.role === 'OWNER') {
      if (m.isActive || !ownerByShop.has(shopId)) ownerByShop.set(shopId, m.userId.toString());
    } else if (m.role === 'OPERATOR' && m.isActive) {
      staffCountByShop.set(shopId, (staffCountByShop.get(shopId) ?? 0) + 1);
    }
  }
  const userById = await loadUsersById([...new Set(ownerByShop.values())]);

  return shops.flatMap((shop) => {
    const shopId = shop._id.toString();
    const ownerUserId = ownerByShop.get(shopId);
    const owner = ownerUserId ? userById.get(ownerUserId) : undefined;
    return !ownerUserId || !owner
      ? []
      : [
          {
            shopId,
            shopName: shop.name,
            shopSlug: shop.slug,
            isActive: shop.isActive,
            archivedAt: shop.archivedAt ?? null,
            ownerUserId,
            ownerEmail: owner.email,
            ownerName: owner.name ?? null,
            ownerActive: owner.isActive,
            staffCount: staffCountByShop.get(shopId) ?? 0,
            createdAt: shop.createdAt,
          },
        ];
  });
}

/** MongoDB repository for Super Admin platform visibility, shop governance, and audit logs. */
export function createMongoAdminRepository(): AdminRepository {
  async function findShopWithOwner(shopId: string): Promise<AdminShopAggregate | null> {
    const shop = Types.ObjectId.isValid(shopId)
      ? await ShopModel.findOne({
          _id: new Types.ObjectId(shopId),
          deletedAt: null,
        }).lean<ShopDocument | null>()
      : null;
    return shop ? ((await buildShopAggregates([shop]))[0] ?? null) : null;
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

    async listShops(query) {
      const rows = await buildShopAggregates(
        await ShopModel.find({ deletedAt: null }).sort({ createdAt: -1 }).lean<ShopDocument[]>(),
      );
      return filterAndPaginate(rows, query, (r) => [
        r.shopName,
        r.shopSlug,
        r.ownerEmail,
        r.ownerName,
      ]);
    },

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

    async listActivity(query) {
      const audits = await AuditLogModel.find(ADMIN_AUDIT_FILTER)
        .sort({ createdAt: -1 })
        .limit(500)
        .lean<AuditLogDocument[]>();
      const actorIds = [
        ...new Set(audits.map((a) => a.actorUserId?.toString()).filter((v): v is string => !!v)),
      ];
      const userById = await loadUsersById(actorIds);
      const mapped = audits.map((a) => ({
        id: a._id.toString(),
        action: a.action,
        targetType: a.targetType,
        targetId: a.targetId ?? null,
        actorEmail: a.actorUserId ? (userById.get(a.actorUserId.toString())?.email ?? null) : null,
        createdAt: a.createdAt,
      }));
      return filterAndPaginate(mapped, query, (i) => [
        i.action,
        i.targetType,
        i.targetId,
        i.actorEmail,
      ]);
    },
  };
}
