import type { AdminOwnersQuery } from '@printdesk/contracts';
import { escapeMongoRegex } from '@printdesk/server-core';
import { Types } from 'mongoose';
import {
  MembershipModel,
  ShopModel,
  UserModel,
  type MembershipDocument,
  type ShopDocument,
  type UserDocument,
} from '../models/index.js';
import { filterAndPaginate } from './admin.repo.js';
import { setMongoUserActiveStatus } from './adminQueries.js';
import { buildAdminOwnerAggregate, type AdminOwnerAggregate } from './platformRbac.types.js';

async function loadOwnerAggregates(ownerIds?: Types.ObjectId[]): Promise<AdminOwnerAggregate[]> {
  const ownerFilter: Record<string, unknown> = { role: 'OWNER', isActive: true };
  if (ownerIds) ownerFilter.userId = { $in: ownerIds };

  const ownerMemberships = await MembershipModel.find(ownerFilter)
    .select('userId shopId')
    .lean<Array<Pick<MembershipDocument, 'userId' | 'shopId'>>>();
  if (ownerMemberships.length === 0) return [];

  const uniqueUserIds = [...new Set(ownerMemberships.map((m) => m.userId.toString()))].map(
    (id) => new Types.ObjectId(id),
  );
  const uniqueShopIds = [...new Set(ownerMemberships.map((m) => m.shopId.toString()))].map(
    (id) => new Types.ObjectId(id),
  );

  const [users, shops, staffCounts] = await Promise.all([
    UserModel.find({ _id: { $in: uniqueUserIds }, deletedAt: null }).lean<UserDocument[]>(),
    ShopModel.find({ _id: { $in: uniqueShopIds }, deletedAt: null }).lean<ShopDocument[]>(),
    MembershipModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { shopId: { $in: uniqueShopIds }, role: 'OPERATOR', isActive: true } },
      { $group: { _id: '$shopId', count: { $sum: 1 } } },
    ]),
  ]);

  const userById = new Map(users.map((u) => [u._id.toString(), u]));
  const shopById = new Map(shops.map((s) => [s._id.toString(), s]));
  const staffMap = new Map(staffCounts.map((c) => [c._id.toString(), c.count]));
  const shopsByOwner = new Map<string, AdminOwnerAggregate['shops']>();

  for (const m of ownerMemberships) {
    const shop = shopById.get(m.shopId.toString());
    if (!shop) continue;
    const list = shopsByOwner.get(m.userId.toString()) ?? [];
    list.push({
      shopId: shop._id.toString(),
      shopName: shop.name,
      shopSlug: shop.slug,
      isActive: shop.isActive,
      archivedAt: shop.archivedAt ?? null,
      staffCount: staffMap.get(shop._id.toString()) ?? 0,
    });
    shopsByOwner.set(m.userId.toString(), list);
  }

  const out: AdminOwnerAggregate[] = [];
  for (const [ownerId, ownerShops] of shopsByOwner.entries()) {
    const user = userById.get(ownerId);
    if (user) out.push(buildAdminOwnerAggregate(ownerId, user, ownerShops));
  }
  return out.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function queryMongoShopOwners(
  query: AdminOwnersQuery,
): Promise<{ items: AdminOwnerAggregate[]; total: number }> {
  let rows = await loadOwnerAggregates();
  if (query.status === 'ACTIVE') rows = rows.filter((r) => r.isActive);
  else if (query.status === 'SUSPENDED') rows = rows.filter((r) => !r.isActive);

  const term = query.search?.trim() ?? '';
  if (term) {
    const regex = new RegExp(escapeMongoRegex(term), 'i');
    rows = rows.filter(
      (r) =>
        regex.test(r.email) ||
        (r.name ? regex.test(r.name) : false) ||
        r.shops.some((s) => regex.test(s.shopName) || regex.test(s.shopSlug)),
    );
  }
  return filterAndPaginate(rows, { page: query.page, limit: query.limit }, () => []);
}

export async function findMongoShopOwnerById(
  ownerUserId: string,
): Promise<AdminOwnerAggregate | null> {
  if (!Types.ObjectId.isValid(ownerUserId)) return null;
  const rows = await loadOwnerAggregates([new Types.ObjectId(ownerUserId)]);
  return rows[0] ?? null;
}

export async function updateMongoShopOwnerStatus(input: {
  ownerUserId: string;
  isActive: boolean;
  now: Date;
}): Promise<AdminOwnerAggregate | null> {
  const matched = await setMongoUserActiveStatus(input.ownerUserId, input.isActive, input.now);
  return matched ? findMongoShopOwnerById(input.ownerUserId) : null;
}
