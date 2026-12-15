import { escapeMongoRegex } from '@printdesk/server-core';
import { Types } from 'mongoose';
import {
  MembershipModel,
  ShopModel,
  UserModel,
  type ShopDocument,
  type UserDocument,
} from '../models/index.js';
import type { AdminShopAggregate } from './admin.repo.js';

export const toObjectIds = (ids: string[]) => ids.map((id) => new Types.ObjectId(id));

export async function loadAdminUsersById(
  ids: string[],
): Promise<Map<string, Pick<UserDocument, '_id' | 'email' | 'name' | 'isActive'>>> {
  if (ids.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: toObjectIds(ids) } })
    .select('email name isActive')
    .lean<Array<Pick<UserDocument, '_id' | 'email' | 'name' | 'isActive'>>>();
  return new Map(users.map((u) => [u._id.toString(), u]));
}

export async function queryAdminShops(input: {
  matchFilter: Record<string, unknown>;
  search?: string | undefined;
  page: number;
  limit: number;
}): Promise<{ items: AdminShopAggregate[]; total: number }> {
  const term = input.search?.trim() ?? '';
  const pipeline: Array<Record<string, unknown>> = [
    { $match: input.matchFilter },
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $lookup: {
        from: MembershipModel.collection.name,
        let: { sid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$shopId', '$$sid'] }, role: 'OWNER' } },
          { $sort: { isActive: -1, createdAt: 1 } },
          { $limit: 1 },
          { $project: { userId: 1 } },
        ],
        as: 'ownerMember',
      },
    },
    { $unwind: '$ownerMember' },
    {
      $lookup: {
        from: UserModel.collection.name,
        localField: 'ownerMember.userId',
        foreignField: '_id',
        pipeline: [{ $project: { email: 1, name: 1, isActive: 1 } }],
        as: 'owner',
      },
    },
    { $unwind: '$owner' },
  ];
  if (term) {
    const regex = { $regex: escapeMongoRegex(term), $options: 'i' };
    pipeline.push({
      $match: {
        $or: [{ name: regex }, { slug: regex }, { 'owner.email': regex }, { 'owner.name': regex }],
      },
    });
  }
  const skip = (input.page - 1) * input.limit;
  pipeline.push({
    $facet: { items: [{ $skip: skip }, { $limit: input.limit }], meta: [{ $count: 'total' }] },
  });

  type AggregatedShop = ShopDocument & {
    owner: Pick<UserDocument, '_id' | 'email' | 'name' | 'isActive'>;
  };
  const [facet] = await ShopModel.aggregate<{
    items: AggregatedShop[];
    meta: Array<{ total: number }>;
  }>(pipeline as never);
  const docs = facet?.items ?? [];
  const total = facet?.meta[0]?.total ?? 0;
  if (docs.length === 0) return { items: [], total };

  const counts = await MembershipModel.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { shopId: { $in: docs.map((d) => d._id) }, role: 'OPERATOR', isActive: true } },
    { $group: { _id: '$shopId', count: { $sum: 1 } } },
  ]);
  const staffMap = new Map(counts.map((c) => [c._id.toString(), c.count]));
  return {
    total,
    items: docs.map((s) => ({
      shopId: s._id.toString(),
      shopName: s.name,
      shopSlug: s.slug,
      isActive: s.isActive,
      archivedAt: s.archivedAt ?? null,
      ownerUserId: s.owner._id.toString(),
      ownerEmail: s.owner.email,
      ownerName: s.owner.name ?? null,
      ownerActive: s.owner.isActive,
      staffCount: staffMap.get(s._id.toString()) ?? 0,
      createdAt: s.createdAt,
    })),
  };
}
