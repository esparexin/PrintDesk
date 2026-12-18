import { Types } from 'mongoose';
import { createConflictError, isMongoDuplicateKey } from '@printdesk/server-core';
import { consumeChallengeAtomically } from '../models/defineModel.js';
import {
  AuditLogModel,
  EmailChangeChallengeModel,
  MembershipModel,
  OtpVerificationModel,
  SessionModel,
  UserModel,
  type OtpVerificationDocument,
  type SessionDocument,
  type UserDocument,
} from '../models/index.js';
import {
  mapOtpDocument,
  mapSessionDocument,
  mapUserDocument,
  toOptionalObjectId,
} from './authMappers.js';
import { mongoEmailChangeMethods } from './emailChange.repo.js';
import type { AuthRepositories } from './interfaces.js';

export function createMongoAuthRepositories(): AuthRepositories {
  return {
    async findOrCreateUserByEmail(email) {
      const doc = await UserModel.findOneAndUpdate(
        { email },
        { $setOnInsert: { email, name: null, isActive: true } },
        { upsert: true, new: true },
      ).lean<UserDocument>();
      return mapUserDocument(doc);
    },

    async findUserById(userId) {
      if (!Types.ObjectId.isValid(userId)) return null;
      const doc = await UserModel.findById(userId).lean<UserDocument | null>();
      return doc ? mapUserDocument(doc) : null;
    },

    async findUserByEmail(email) {
      const doc = await UserModel.findOne({ email }).lean<UserDocument | null>();
      return doc ? mapUserDocument(doc) : null;
    },

    async updateUserName(userId, name) {
      if (!Types.ObjectId.isValid(userId)) return null;
      const doc = await UserModel.findByIdAndUpdate(
        userId,
        { $set: { name } },
        { returnDocument: 'after' },
      ).lean<UserDocument | null>();
      return doc ? mapUserDocument(doc) : null;
    },

    async updateUserEmail(userId, email) {
      if (!Types.ObjectId.isValid(userId)) return null;
      try {
        const doc = await UserModel.findByIdAndUpdate(
          userId,
          { $set: { email } },
          { returnDocument: 'after' },
        ).lean<UserDocument | null>();
        return doc ? mapUserDocument(doc) : null;
      } catch (err) {
        if (isMongoDuplicateKey(err)) {
          throw createConflictError('An account with this email already exists');
        }
        throw err;
      }
    },

    async anonymizeAndDeleteUserAccount(userId, deletedEmail, previousEmail, now) {
      if (!Types.ObjectId.isValid(userId)) return false;
      const userObjId = new Types.ObjectId(userId);
      const res = await UserModel.updateOne(
        { _id: userObjId, isActive: true },
        {
          $set: { isActive: false, name: null, email: deletedEmail, deletedAt: now },
          $unset: { adminRole: 1 },
        },
      );
      if (res.matchedCount === 0) return false;
      await Promise.all([
        MembershipModel.updateMany({ userId: userObjId }, { $set: { isActive: false } }),
        SessionModel.updateMany(
          { userId: userObjId, revokedAt: null },
          { $set: { revokedAt: now } },
        ),
        OtpVerificationModel.deleteMany({ email: previousEmail.trim().toLowerCase() }),
        EmailChangeChallengeModel.deleteMany({ userId: userObjId }),
      ]);
      return true;
    },

    async findLatestOtpByEmail(email) {
      const doc = await OtpVerificationModel.findOne({ email })
        .sort({ createdAt: -1 })
        .lean<OtpVerificationDocument | null>();
      return doc ? mapOtpDocument(doc) : null;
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
      return mapOtpDocument(doc);
    },

    consumeOtpAtomically: (id, now) => consumeChallengeAtomically(OtpVerificationModel, id, now),

    async incrementOtpAttempts(id) {
      if (!Types.ObjectId.isValid(id)) return 0;
      const updated = await OtpVerificationModel.findOneAndUpdate(
        { _id: id, consumedAt: null },
        { $inc: { attempts: 1 } },
        { new: true },
      ).lean<OtpVerificationDocument | null>();
      return updated?.attempts ?? 0;
    },

    ...mongoEmailChangeMethods,

    async createSession(input) {
      const doc = await SessionModel.create({
        userId: new Types.ObjectId(input.userId),
        tokenHash: input.tokenHash,
        csrfTokenHash: input.csrfTokenHash,
        activeShopId: input.activeShopId ? new Types.ObjectId(input.activeShopId) : null,
        expiresAt: input.expiresAt,
        revokedAt: null,
      });
      return mapSessionDocument(doc);
    },

    async findActiveSessionByTokenHash(tokenHash, now) {
      const doc = await SessionModel.findOne({
        tokenHash,
        revokedAt: null,
        expiresAt: { $gt: now },
      }).lean<SessionDocument | null>();
      return doc ? mapSessionDocument(doc) : null;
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

    async listActiveSessionsForUser(userId, now) {
      if (!Types.ObjectId.isValid(userId)) return [];
      const docs = await SessionModel.find({
        userId: new Types.ObjectId(userId),
        revokedAt: null,
        expiresAt: { $gt: now },
      })
        .sort({ createdAt: -1 })
        .lean<SessionDocument[]>();
      return docs.map(mapSessionDocument);
    },

    async revokeSessionByIdForUser(userId, sessionId, now) {
      if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(sessionId)) return false;
      const res = await SessionModel.updateOne(
        { _id: new Types.ObjectId(sessionId), userId: new Types.ObjectId(userId), revokedAt: null },
        { $set: { revokedAt: now } },
      );
      return res.modifiedCount > 0;
    },

    async revokeOtherSessionsForUser(userId, keepSessionId, now) {
      if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(keepSessionId)) return 0;
      const res = await SessionModel.updateMany(
        {
          userId: new Types.ObjectId(userId),
          _id: { $ne: new Types.ObjectId(keepSessionId) },
          revokedAt: null,
        },
        { $set: { revokedAt: now } },
      );
      return res.modifiedCount;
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
        shopId: toOptionalObjectId(input.shopId),
        actorUserId: toOptionalObjectId(input.actorUserId),
        actorRole: input.actorRole ?? null,
        actorScope: input.actorScope ?? null,
        orderId: input.orderId ?? null,
        fileId: input.fileId ?? null,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
      });
    },
  };
}
