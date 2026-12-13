import { Schema, type Types } from 'mongoose';
import { CHALLENGE_LIFECYCLE_FIELDS, getOrCreateModel } from './defineModel.js';

export interface EmailChangeChallengeDocument {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  currentEmail: string;
  newEmail: string;
  currentCodeHash: string;
  newCodeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const emailChangeChallengeSchema = new Schema<EmailChangeChallengeDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    currentEmail: { type: String, required: true, trim: true, lowercase: true },
    newEmail: { type: String, required: true, trim: true, lowercase: true },
    currentCodeHash: { type: String, required: true },
    newCodeHash: { type: String, required: true },
    ...CHALLENGE_LIFECYCLE_FIELDS,
  },
  { timestamps: true, versionKey: false },
);

emailChangeChallengeSchema.index({ userId: 1, createdAt: -1 });
emailChangeChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const EmailChangeChallengeModel = getOrCreateModel<EmailChangeChallengeDocument>(
  'EmailChangeChallenge',
  emailChangeChallengeSchema,
);
