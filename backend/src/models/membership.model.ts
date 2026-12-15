import { USER_ROLES, type UserRole } from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export interface MembershipDocument {
  _id: Types.ObjectId;
  shopId: Types.ObjectId;
  userId: Types.ObjectId;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const membershipSchema = new Schema<MembershipDocument>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: USER_ROLES, required: true },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true, versionKey: false },
);

membershipSchema.index({ shopId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1, isActive: 1 });
membershipSchema.index({ isActive: 1, role: 1 });

export const MembershipModel = getOrCreateModel<MembershipDocument>('Membership', membershipSchema);
