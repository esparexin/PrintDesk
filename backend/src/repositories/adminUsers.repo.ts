import {
  ADMIN_ROLES,
  type AdminRole,
  type AdminUserMembershipDto,
  type AdminUserRoleFilter,
  type AdminUserStatusFilter,
  type UserRole,
} from '@printdesk/contracts';
import { escapeMongoRegex } from '@printdesk/server-core';
import { Types } from 'mongoose';
import {
  MembershipModel,
  SessionModel,
  ShopModel,
  UserModel,
  type UserDocument,
} from '../models/index.js';
import { mapUserDocument } from './authMappers.js';

export interface AdminUserAggregate {
  id: string;
  email: string;
  name: string | null;
  isActive: boolean;
  adminRole?: AdminRole | undefined;
  memberships: AdminUserMembershipDto[];
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminUsersRepoQuery {
  page: number;
  limit: number;
  search?: string | undefined;
  status?: AdminUserStatusFilter | undefined;
  role?: AdminUserRoleFilter | undefined;
  envSuperAdminEmails?: readonly string[] | undefined;
}

type AggregatedAdminUser = UserDocument & {
  memberships: Array<{
    shopId: Types.ObjectId;
    shopName: string;
    shopSlug: string;
    role: UserRole;
    isActive: boolean;
  }>;
};

function mapAggregatedUser(doc: AggregatedAdminUser): AdminUserAggregate {
  return {
    ...mapUserDocument(doc),
    memberships: (doc.memberships ?? []).map((m) => ({
      shopId: m.shopId.toString(),
      shopName: m.shopName,
      shopSlug: m.shopSlug,
      role: m.role,
      isActive: m.isActive,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function buildUserPreLookupMatch(query: AdminUsersRepoQuery): Record<string, unknown> {
  const match: Record<string, unknown> = { deletedAt: null };
  if (query.status === 'ACTIVE') match.isActive = true;
  else if (query.status === 'SUSPENDED') match.isActive = false;
  return match;
}

function buildRoleFilterStage(
  role: AdminUserRoleFilter | undefined,
  envEmails: readonly string[],
): Record<string, unknown> | null {
  if (!role || role === 'ALL') return null;
  if (role === 'ADMIN_ONLY') {
    const clauses: Array<Record<string, unknown>> = [{ adminRole: { $in: [...ADMIN_ROLES] } }];
    if (envEmails.length > 0) clauses.push({ email: { $in: [...envEmails] } });
    return { $or: clauses };
  }
  if (role === 'OWNER' || role === 'OPERATOR') {
    return { memberships: { $elemMatch: { role, isActive: true } } };
  }
  const notEnvClause = envEmails.length > 0 ? [{ email: { $nin: [...envEmails] } }] : [];
  return {
    $and: [
      { adminRole: { $nin: [...ADMIN_ROLES] } },
      ...notEnvClause,
      { memberships: { $not: { $elemMatch: { isActive: true } } } },
    ],
  };
}

function buildMembershipLookupStages(): Array<Record<string, unknown>> {
  return [
    {
      $lookup: {
        from: MembershipModel.collection.name,
        let: { uid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$userId', '$$uid'] } } },
          {
            $lookup: {
              from: ShopModel.collection.name,
              localField: 'shopId',
              foreignField: '_id',
              pipeline: [{ $match: { deletedAt: null } }, { $project: { name: 1, slug: 1 } }],
              as: 'shop',
            },
          },
          { $unwind: '$shop' },
          {
            $project: {
              _id: 0,
              shopId: '$shop._id',
              shopName: '$shop.name',
              shopSlug: '$shop.slug',
              role: 1,
              isActive: 1,
            },
          },
        ],
        as: 'memberships',
      },
    },
  ];
}

export async function queryAdminUsers(
  query: AdminUsersRepoQuery,
): Promise<{ items: AdminUserAggregate[]; total: number }> {
  const envEmails = (query.envSuperAdminEmails ?? []).map((e) => e.trim().toLowerCase());
  const pipeline: Array<Record<string, unknown>> = [
    { $match: buildUserPreLookupMatch(query) },
    ...buildMembershipLookupStages(),
  ];
  const roleStage = buildRoleFilterStage(query.role, envEmails);
  if (roleStage) pipeline.push({ $match: roleStage });

  const term = query.search?.trim() ?? '';
  if (term) {
    const regex = { $regex: escapeMongoRegex(term), $options: 'i' };
    pipeline.push({
      $match: {
        $or: [
          { email: regex },
          { name: regex },
          { 'memberships.shopName': regex },
          { 'memberships.shopSlug': regex },
        ],
      },
    });
  }

  const skip = (query.page - 1) * query.limit;
  pipeline.push(
    { $sort: { createdAt: -1, _id: -1 } },
    { $facet: { items: [{ $skip: skip }, { $limit: query.limit }], meta: [{ $count: 'total' }] } },
  );

  const [facet] = await UserModel.aggregate<{
    items: AggregatedAdminUser[];
    meta: Array<{ total: number }>;
  }>(pipeline as never);
  return {
    total: facet?.meta[0]?.total ?? 0,
    items: (facet?.items ?? []).map(mapAggregatedUser),
  };
}

export async function findMongoAdminUser(userId: string): Promise<AdminUserAggregate | null> {
  if (!Types.ObjectId.isValid(userId)) return null;
  const rows = await UserModel.aggregate<AggregatedAdminUser>([
    { $match: { _id: new Types.ObjectId(userId), deletedAt: null } },
    ...buildMembershipLookupStages(),
  ] as never);
  return rows[0] ? mapAggregatedUser(rows[0]) : null;
}

export async function countMongoActiveSuperAdmins(
  envSuperAdminEmails: readonly string[],
  excludeUserId?: string,
): Promise<number> {
  const envEmails = envSuperAdminEmails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  const orClauses: Array<Record<string, unknown>> = [{ adminRole: 'SUPER_ADMIN' }];
  if (envEmails.length > 0) orClauses.push({ email: { $in: envEmails } });
  const filter: Record<string, unknown> = { isActive: true, deletedAt: null, $or: orClauses };
  if (excludeUserId && Types.ObjectId.isValid(excludeUserId)) {
    filter._id = { $ne: new Types.ObjectId(excludeUserId) };
  }
  return UserModel.countDocuments(filter);
}

export async function updateMongoUserStatus(input: {
  userId: string;
  isActive: boolean;
  now: Date;
}): Promise<AdminUserAggregate | null> {
  if (!Types.ObjectId.isValid(input.userId)) return null;
  const userObjId = new Types.ObjectId(input.userId);
  const res = await UserModel.updateOne(
    { _id: userObjId, deletedAt: null },
    { $set: { isActive: input.isActive } },
  );
  if (res.matchedCount === 0) return null;
  if (!input.isActive) {
    await SessionModel.updateMany(
      { userId: userObjId, revokedAt: null },
      { $set: { revokedAt: input.now } },
    );
  }
  return findMongoAdminUser(input.userId);
}

export async function updateMongoUserAdminRole(input: {
  userId: string;
  adminRole: AdminRole | null;
}): Promise<AdminUserAggregate | null> {
  if (!Types.ObjectId.isValid(input.userId)) return null;
  const userObjId = new Types.ObjectId(input.userId);
  const update =
    input.adminRole === null
      ? { $unset: { adminRole: 1 } }
      : { $set: { adminRole: input.adminRole } };
  const res = await UserModel.updateOne({ _id: userObjId, deletedAt: null }, update);
  if (res.matchedCount === 0) return null;
  return findMongoAdminUser(input.userId);
}
