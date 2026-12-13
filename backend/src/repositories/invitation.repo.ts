import { Types } from 'mongoose';
import {
  StaffInvitationModel,
  type ShopDocument,
  type StaffInvitationDocument,
  type UserDocument,
} from '../models/index.js';
import type { StaffInvitationRecord, StaffInvitationRepositories } from './interfaces.js';

type PopulatedInvitation = Omit<StaffInvitationDocument, 'shopId' | 'invitedByUserId'> & {
  shopId: Pick<ShopDocument, '_id' | 'name' | 'slug'> | Types.ObjectId;
  invitedByUserId: Pick<UserDocument, '_id' | 'email'> | Types.ObjectId | null;
};

function mapInvitation(doc: PopulatedInvitation): StaffInvitationRecord {
  const shopPop =
    doc.shopId && typeof doc.shopId === 'object' && 'slug' in doc.shopId ? doc.shopId : null;
  const inviterPop =
    doc.invitedByUserId && typeof doc.invitedByUserId === 'object' && 'email' in doc.invitedByUserId
      ? doc.invitedByUserId
      : null;

  return {
    id: doc._id.toString(),
    shopId: shopPop ? shopPop._id.toString() : String(doc.shopId),
    shopName: shopPop?.name ?? 'PrintDesk Shop',
    shopSlug: shopPop?.slug ?? 'print-shop',
    email: doc.email,
    role: doc.role,
    tokenHash: doc.tokenHash,
    invitedByUserId: inviterPop ? inviterPop._id.toString() : String(doc.invitedByUserId),
    invitedByEmail: inviterPop?.email ?? null,
    status: doc.status,
    expiresAt: doc.expiresAt,
    acceptedAt: doc.acceptedAt ?? null,
    acceptedByUserId: doc.acceptedByUserId ? doc.acceptedByUserId.toString() : null,
    revokedAt: doc.revokedAt ?? null,
    createdAt: doc.createdAt,
  };
}

async function queryMany(
  filter: Record<string, unknown>,
  limit = 50,
): Promise<StaffInvitationRecord[]> {
  const docs = await StaffInvitationModel.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate<{ shopId: Pick<ShopDocument, '_id' | 'name' | 'slug'> }>('shopId', 'name slug')
    .populate<{ invitedByUserId: Pick<UserDocument, '_id' | 'email'> | null }>(
      'invitedByUserId',
      'email',
    )
    .lean<PopulatedInvitation[]>();
  return docs.map(mapInvitation);
}

async function queryOne(filter: Record<string, unknown>): Promise<StaffInvitationRecord | null> {
  const rows = await queryMany(filter, 1);
  return rows[0] ?? null;
}

/**
 * Creates MongoDB persistence operations for 24-hour staff invitations.
 */
export function createMongoInvitationRepositories(): StaffInvitationRepositories {
  return {
    async create(input) {
      const created = await StaffInvitationModel.create({
        shopId: new Types.ObjectId(input.shopId),
        email: input.email.trim().toLowerCase(),
        role: input.role,
        tokenHash: input.tokenHash,
        invitedByUserId: new Types.ObjectId(input.invitedByUserId),
        status: 'PENDING',
        expiresAt: input.expiresAt,
      });
      const hydrated = await queryOne({ _id: created._id });
      if (!hydrated) {
        throw new Error('Failed to load created staff invitation');
      }
      return hydrated;
    },

    async countPendingByShop(shopId, now) {
      if (!Types.ObjectId.isValid(shopId)) return 0;
      return StaffInvitationModel.countDocuments({
        shopId: new Types.ObjectId(shopId),
        status: 'PENDING',
        expiresAt: { $gt: now },
      });
    },

    async findPendingByShopAndEmail(shopId, email, now) {
      if (!Types.ObjectId.isValid(shopId)) return null;
      return queryOne({
        shopId: new Types.ObjectId(shopId),
        email: email.trim().toLowerCase(),
        status: 'PENDING',
        expiresAt: { $gt: now },
      });
    },

    async findById(invitationId) {
      if (!Types.ObjectId.isValid(invitationId)) return null;
      return queryOne({ _id: new Types.ObjectId(invitationId) });
    },

    async findByTokenHash(tokenHash) {
      return queryOne({ tokenHash });
    },

    async listByShop(shopId) {
      if (!Types.ObjectId.isValid(shopId)) return [];
      return queryMany({ shopId: new Types.ObjectId(shopId) }, 50);
    },

    async listPendingByEmail(email, now) {
      return queryMany(
        {
          email: email.trim().toLowerCase(),
          status: 'PENDING',
          expiresAt: { $gt: now },
        },
        25,
      );
    },

    async consumeAtomically(invitationId, userId, now) {
      if (!Types.ObjectId.isValid(invitationId) || !Types.ObjectId.isValid(userId)) return false;
      const updated = await StaffInvitationModel.findOneAndUpdate(
        {
          _id: new Types.ObjectId(invitationId),
          status: 'PENDING',
          expiresAt: { $gt: now },
        },
        {
          $set: {
            status: 'ACCEPTED',
            acceptedAt: now,
            acceptedByUserId: new Types.ObjectId(userId),
          },
        },
        { returnDocument: 'after' },
      ).lean();
      return updated !== null;
    },

    async revokeById(invitationId, now) {
      if (!Types.ObjectId.isValid(invitationId)) return false;
      const updated = await StaffInvitationModel.findOneAndUpdate(
        {
          _id: new Types.ObjectId(invitationId),
          status: 'PENDING',
        },
        { $set: { status: 'REVOKED', revokedAt: now } },
        { returnDocument: 'after' },
      ).lean();
      return updated !== null;
    },

    async deletePendingById(invitationId) {
      if (!Types.ObjectId.isValid(invitationId)) return;
      await StaffInvitationModel.deleteOne({
        _id: new Types.ObjectId(invitationId),
        status: 'PENDING',
      });
    },
  };
}
