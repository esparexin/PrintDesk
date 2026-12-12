import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export interface SessionDocument {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  csrfTokenHash: string;
  activeShopId: Types.ObjectId | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<SessionDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    csrfTokenHash: { type: String, required: true },
    activeShopId: { type: Schema.Types.ObjectId, ref: 'Shop', default: null },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ userId: 1, revokedAt: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SessionModel = getOrCreateModel<SessionDocument>('Session', sessionSchema);
