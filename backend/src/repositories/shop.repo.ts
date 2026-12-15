import { V1_SHOP_POLICY } from '@printdesk/contracts';
import { createConflictError, isMongoDuplicateKey } from '@printdesk/server-core';
import { Types } from 'mongoose';
import {
  MembershipModel,
  SessionModel,
  ShopModel,
  UserModel,
  type MembershipDocument,
  type ShopDocument,
  type UserDocument,
} from '../models/index.js';
import type { ShopLogoRecord, ShopRepositories } from './interfaces.js';
import { executeSoftDeleteShopCascade } from './shopLifecycle.js';
import { mapMembershipDocument as mapMembership, mapShopDocument } from './shopMappers.js';

export function createMongoShopRepositories(): ShopRepositories {
  async function applyShopUpdate(shopId: string, update: Record<string, unknown>) {
    if (!Types.ObjectId.isValid(shopId)) return null;
    const filter = { _id: new Types.ObjectId(shopId), deletedAt: null };
    if (Object.keys(update).length === 0) {
      const existing = await ShopModel.findOne(filter).lean<ShopDocument | null>();
      return existing ? mapShopDocument(existing) : null;
    }
    const doc = await ShopModel.findOneAndUpdate(filter, update, {
      returnDocument: 'after',
    }).lean<ShopDocument | null>();
    return doc ? mapShopDocument(doc) : null;
  }

  return {
    async createShopWithOwner(input) {
      const ownerObjId = new Types.ObjectId(input.ownerUserId);
      const now = new Date();
      const lockExpiry = new Date(now.getTime() - 30_000);
      const lockedUser = await UserModel.findOneAndUpdate(
        {
          _id: ownerObjId,
          $or: [
            { shopRegistrationLockedAt: null },
            { shopRegistrationLockedAt: { $exists: false } },
            { shopRegistrationLockedAt: { $lt: lockExpiry } },
          ],
        },
        { $set: { shopRegistrationLockedAt: now } },
      ).lean<UserDocument | null>();
      if (!lockedUser) {
        throw createConflictError('Shop registration is already in progress. Please try again.');
      }

      try {
        const ownedCount = await MembershipModel.countDocuments({
          userId: ownerObjId,
          role: 'OWNER',
          isActive: true,
        });
        if (ownedCount >= V1_SHOP_POLICY.maxOwnedShopsPerUser) {
          throw createConflictError(
            'Additional shop registration is currently unavailable. Each account can own one shop in V1.',
          );
        }

        let shop: ShopDocument;
        try {
          shop = await ShopModel.create({
            name: input.name,
            slug: input.slug,
            isActive: true,
          });
        } catch (err) {
          if (isMongoDuplicateKey(err)) {
            throw createConflictError('A shop with this slug already exists');
          }
          throw err;
        }

        try {
          await MembershipModel.create({
            shopId: shop._id,
            userId: ownerObjId,
            role: 'OWNER',
            isActive: true,
          });
        } catch (err) {
          await ShopModel.deleteOne({ _id: shop._id }).catch(() => undefined);
          throw err;
        }

        return mapShopDocument(shop);
      } finally {
        await UserModel.updateOne(
          { _id: ownerObjId },
          { $set: { shopRegistrationLockedAt: null } },
        ).catch(() => undefined);
      }
    },

    async findShopById(shopId) {
      if (!Types.ObjectId.isValid(shopId)) return null;
      const doc = await ShopModel.findOne({
        _id: new Types.ObjectId(shopId),
        deletedAt: null,
      }).lean<ShopDocument | null>();
      return doc ? mapShopDocument(doc) : null;
    },

    async findShopBySlug(slug) {
      const doc = await ShopModel.findOne({ slug, deletedAt: null }).lean<ShopDocument | null>();
      return doc ? mapShopDocument(doc) : null;
    },

    async updateShopById(shopId, patch) {
      return applyShopUpdate(shopId, { $set: patch });
    },

    async updateShopProfileById(shopId, patch) {
      const update: Record<string, unknown> = {};
      if (Object.keys(patch.setFields).length > 0) update['$set'] = patch.setFields;
      if (patch.unsetFields.length > 0) {
        update['$unset'] = Object.fromEntries(patch.unsetFields.map((key) => [key, '']));
      }
      return applyShopUpdate(shopId, update);
    },

    async updateShopLogoById(shopId, logo: ShopLogoRecord | null) {
      const update = logo ? { $set: { logo } } : { $unset: { logo: '' } };
      return applyShopUpdate(shopId, update);
    },

    softDeleteShopAtomic: executeSoftDeleteShopCascade,

    async listMembershipsForUser(userId) {
      if (!Types.ObjectId.isValid(userId)) return [];
      const rows = await MembershipModel.find({
        userId: new Types.ObjectId(userId),
        isActive: true,
      })
        .populate<{ shopId: ShopDocument | null }>('shopId', 'name slug isActive deletedAt')
        .lean();

      return rows
        .filter(
          (row): row is typeof row & { shopId: ShopDocument } =>
            row.shopId !== null && !row.shopId.deletedAt,
        )
        .map((row) => ({
          shopId: row.shopId._id.toString(),
          shopName: row.shopId.name,
          shopSlug: row.shopId.slug,
          shopActive: row.shopId.isActive,
          role: row.role,
        }));
    },

    async findMembership(shopId, userId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(userId)) return null;
      const doc = await MembershipModel.findOne({
        shopId: new Types.ObjectId(shopId),
        userId: new Types.ObjectId(userId),
        isActive: true,
      }).lean<MembershipDocument | null>();
      return doc ? mapMembership(doc) : null;
    },

    async findActiveOwnerUserIdByShopId(shopId) {
      if (!Types.ObjectId.isValid(shopId)) return null;
      const doc = await MembershipModel.findOne(
        { shopId: new Types.ObjectId(shopId), role: 'OWNER', isActive: true },
        { userId: 1 },
      ).lean<{ userId: Types.ObjectId } | null>();
      return doc ? doc.userId.toString() : null;
    },

    async listMembersByShopId(shopId) {
      if (!Types.ObjectId.isValid(shopId)) return [];
      const rows = await MembershipModel.find({
        shopId: new Types.ObjectId(shopId),
        isActive: true,
      })
        .populate<{ userId: UserDocument | null }>('userId', 'email name')
        .sort({ createdAt: 1 })
        .lean();

      return rows
        .filter((row): row is typeof row & { userId: UserDocument } => row.userId !== null)
        .map((row) => ({
          memberId: row._id.toString(),
          userId: row.userId._id.toString(),
          email: row.userId.email,
          name: row.userId.name,
          role: row.role,
          joinedAt: row.createdAt.toISOString(),
        }));
    },

    async findMembershipById(shopId, memberId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(memberId)) return null;
      const doc = await MembershipModel.findOne({
        _id: new Types.ObjectId(memberId),
        shopId: new Types.ObjectId(shopId),
        isActive: true,
      }).lean<MembershipDocument | null>();
      return doc ? mapMembership(doc) : null;
    },

    async upsertMembership(input) {
      const doc = await MembershipModel.findOneAndUpdate(
        {
          shopId: new Types.ObjectId(input.shopId),
          userId: new Types.ObjectId(input.userId),
        },
        { $set: { role: input.role, isActive: true } },
        { upsert: true, new: true },
      ).lean<MembershipDocument>();
      return mapMembership(doc);
    },

    async countActiveOwners(shopId) {
      if (!Types.ObjectId.isValid(shopId)) return 0;
      return MembershipModel.countDocuments({
        shopId: new Types.ObjectId(shopId),
        role: 'OWNER',
        isActive: true,
      });
    },

    async removeMembershipById(shopId, memberId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(memberId)) return false;
      const res = await MembershipModel.deleteOne({
        _id: new Types.ObjectId(memberId),
        shopId: new Types.ObjectId(shopId),
      });
      return res.deletedCount > 0;
    },

    async clearActiveShopOnSessions(userId, shopId) {
      if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(shopId)) return;
      await SessionModel.updateMany(
        {
          userId: new Types.ObjectId(userId),
          activeShopId: new Types.ObjectId(shopId),
        },
        { $set: { activeShopId: null } },
      );
    },
  };
}
