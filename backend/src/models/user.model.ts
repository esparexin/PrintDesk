import { ADMIN_ROLES, type AdminRole } from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export interface UserDocument {
  _id: Types.ObjectId;
  email: string;
  name: string | null;
  isActive: boolean;
  adminRole?: AdminRole;
  shopRegistrationLockedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    email: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, default: null, trim: true },
    isActive: { type: Boolean, required: true, default: true },
    adminRole: { type: String, enum: ADMIN_ROLES, required: false },
    shopRegistrationLockedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ adminRole: 1 }, { sparse: true });

export const UserModel = getOrCreateModel<UserDocument>('User', userSchema);
