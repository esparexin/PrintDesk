import { Types } from 'mongoose';
import {
  AuditLogModel,
  OtpVerificationModel,
  SessionModel,
  UserModel,
  type OtpVerificationDocument,
  type SessionDocument,
  type UserDocument,
} from '../models/index.js';
import type { AuthRepositories, OtpRecord, SessionRecord, UserRecord } from './interfaces.js';

function mapUser(doc: UserDocument): UserRecord {
  return {
    id: doc._id.toString(),
    email: doc.email,
    name: doc.name,
    isActive: doc.isActive,
  };
}

function mapOtp(doc: OtpVerificationDocument): OtpRecord {
  return {
    id: doc._id.toString(),
    email: doc.email,
    codeHash: doc.codeHash,
    attempts: doc.attempts,
    maxAttempts: doc.maxAttempts,
    expiresAt: doc.expiresAt,
    consumedAt: doc.consumedAt,
    createdAt: doc.createdAt,
  };
}

function mapSession(doc: SessionDocument): SessionRecord {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    tokenHash: doc.tokenHash,
    csrfTokenHash: doc.csrfTokenHash,
    activeShopId: doc.activeShopId ? doc.activeShopId.toString() : null,
    expiresAt: doc.expiresAt,
    revokedAt: doc.revokedAt,
  };
}

export function createMongoAuthRepositories(): AuthRepositories {
  return {
    async findOrCreateUserByEmail(email) {
      const doc = await UserModel.findOneAndUpdate(
        { email },
        { $setOnInsert: { email, name: null, isActive: true } },
        { upsert: true, new: true },
      ).lean<UserDocument>();
      return mapUser(doc);
    },

    async findUserById(userId) {
      if (!Types.ObjectId.isValid(userId)) return null;
      const doc = await UserModel.findById(userId).lean<UserDocument | null>();
      return doc ? mapUser(doc) : null;
    },

    async findLatestOtpByEmail(email) {
      const doc = await OtpVerificationModel.findOne({ email })
        .sort({ createdAt: -1 })
        .lean<OtpVerificationDocument | null>();
      return doc ? mapOtp(doc) : null;
    },

    async createOtp(input) {
      const doc = await OtpVerificationModel.create({
        email: input.email,
        codeHash: input.codeHash,
        attempts: 0,
        maxAttempts: input.maxAttempts,
        expiresAt: input.expiresAt,
        consumedAt: null,
      });
      return mapOtp(doc);
    },

    async consumeOtpAtomically(id, now) {
      if (!Types.ObjectId.isValid(id)) return false;
      const updated = await OtpVerificationModel.findOneAndUpdate(
        {
          _id: id,
          consumedAt: null,
          expiresAt: { $gt: now },
          $expr: { $lt: ['$attempts', '$maxAttempts'] },
        },
        { $set: { consumedAt: now } },
        { new: true },
      ).lean();
      return updated !== null;
    },

    async incrementOtpAttempts(id) {
      if (!Types.ObjectId.isValid(id)) return 0;
      const updated = await OtpVerificationModel.findOneAndUpdate(
        { _id: id, consumedAt: null },
        { $inc: { attempts: 1 } },
        { new: true },
      ).lean<OtpVerificationDocument | null>();
      return updated?.attempts ?? 0;
    },

    async createSession(input) {
      const doc = await SessionModel.create({
        userId: new Types.ObjectId(input.userId),
        tokenHash: input.tokenHash,
        csrfTokenHash: input.csrfTokenHash,
        activeShopId: input.activeShopId ? new Types.ObjectId(input.activeShopId) : null,
        expiresAt: input.expiresAt,
        revokedAt: null,
      });
      return mapSession(doc);
    },

    async findActiveSessionByTokenHash(tokenHash, now) {
      const doc = await SessionModel.findOne({
        tokenHash,
        revokedAt: null,
        expiresAt: { $gt: now },
      }).lean<SessionDocument | null>();
      return doc ? mapSession(doc) : null;
    },

    async updateSessionActiveShop(sessionId, shopId) {
      if (!Types.ObjectId.isValid(sessionId)) return;
      await SessionModel.updateOne(
        { _id: sessionId },
        { $set: { activeShopId: shopId ? new Types.ObjectId(shopId) : null } },
      );
    },

    async revokeSessionByTokenHash(tokenHash, now) {
      await SessionModel.updateOne({ tokenHash, revokedAt: null }, { $set: { revokedAt: now } });
    },

    async revokeAllSessionsForUser(userId, now) {
      if (!Types.ObjectId.isValid(userId)) return;
      await SessionModel.updateMany(
        { userId: new Types.ObjectId(userId), revokedAt: null },
        { $set: { revokedAt: now } },
      );
    },

    async recordAudit(input) {
      await AuditLogModel.create({
        shopId:
          input.shopId && Types.ObjectId.isValid(input.shopId)
            ? new Types.ObjectId(input.shopId)
            : null,
        actorUserId:
          input.actorUserId && Types.ObjectId.isValid(input.actorUserId)
            ? new Types.ObjectId(input.actorUserId)
            : null,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
      });
    },
  };
}
