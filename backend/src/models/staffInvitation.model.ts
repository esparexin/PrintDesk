import { USER_ROLES, type UserRole } from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export type StoredInvitationStatus = 'PENDING' | 'ACCEPTED' | 'REVOKED';

export interface StaffInvitationDocument {
  _id: Types.ObjectId;
  shopId: Types.ObjectId;
  email: string;
  role: UserRole;
  tokenHash: string;
  invitedByUserId: Types.ObjectId;
  status: StoredInvitationStatus;
  expiresAt: Date;
  acceptedAt: Date | null;
  acceptedByUserId: Types.ObjectId | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const staffInvitationSchema = new Schema<StaffInvitationDocument>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    role: { type: String, enum: USER_ROLES, required: true },
    tokenHash: { type: String, required: true },
    invitedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['PENDING', 'ACCEPTED', 'REVOKED'], default: 'PENDING' },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
    acceptedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

staffInvitationSchema.index({ tokenHash: 1 }, { unique: true });
staffInvitationSchema.index({ shopId: 1, status: 1, createdAt: -1 });
staffInvitationSchema.index({ email: 1, status: 1, createdAt: -1 });
staffInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 7 * 86_400 });

export const StaffInvitationModel = getOrCreateModel<StaffInvitationDocument>(
  'StaffInvitation',
  staffInvitationSchema,
);
