import { Types } from 'mongoose';
import { consumeChallengeAtomically } from '../models/defineModel.js';
import { EmailChangeChallengeModel, type EmailChangeChallengeDocument } from '../models/index.js';
import type { AuthRepositories, EmailChangeChallengeRecord } from './interfaces.js';

function mapEmailChange(doc: EmailChangeChallengeDocument): EmailChangeChallengeRecord {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    currentEmail: doc.currentEmail,
    newEmail: doc.newEmail,
    currentCodeHash: doc.currentCodeHash,
    newCodeHash: doc.newCodeHash,
    attempts: doc.attempts,
    maxAttempts: doc.maxAttempts,
    expiresAt: doc.expiresAt,
    consumedAt: doc.consumedAt,
    createdAt: doc.createdAt,
  };
}

/**
 * MongoDB repository methods for dual-OTP email change challenges.
 */
export const mongoEmailChangeMethods: Pick<
  AuthRepositories,
  | 'findLatestEmailChangeByUser'
  | 'createEmailChangeChallenge'
  | 'incrementEmailChangeAttempts'
  | 'consumeEmailChangeAtomically'
> = {
  async findLatestEmailChangeByUser(userId) {
    if (!Types.ObjectId.isValid(userId)) return null;
    const doc = await EmailChangeChallengeModel.findOne({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean<EmailChangeChallengeDocument | null>();
    return doc ? mapEmailChange(doc) : null;
  },

  async createEmailChangeChallenge(input) {
    const doc = await EmailChangeChallengeModel.create({
      userId: new Types.ObjectId(input.userId),
      currentEmail: input.currentEmail,
      newEmail: input.newEmail,
      currentCodeHash: input.currentCodeHash,
      newCodeHash: input.newCodeHash,
      attempts: 0,
      maxAttempts: input.maxAttempts,
      expiresAt: input.expiresAt,
      consumedAt: null,
    });
    return mapEmailChange(doc);
  },

  async incrementEmailChangeAttempts(id) {
    if (!Types.ObjectId.isValid(id)) return 0;
    const updated = await EmailChangeChallengeModel.findOneAndUpdate(
      { _id: id, consumedAt: null },
      { $inc: { attempts: 1 } },
      { returnDocument: 'after' },
    ).lean<EmailChangeChallengeDocument | null>();
    return updated?.attempts ?? 0;
  },

  consumeEmailChangeAtomically: (id, now) =>
    consumeChallengeAtomically(EmailChangeChallengeModel, id, now),
};
