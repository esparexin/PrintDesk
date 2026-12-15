import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export interface UserDocument {
  _id: Types.ObjectId;
  email: string;
  name: string | null;
  isActive: boolean;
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
    shopRegistrationLockedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

userSchema.index({ email: 1 }, { unique: true });

export const UserModel = getOrCreateModel<UserDocument>('User', userSchema);
