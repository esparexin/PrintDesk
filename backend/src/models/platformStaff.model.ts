import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export interface PlatformStaffDocument {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  roleId: Types.ObjectId;
  isActive: boolean;
  assignedByUserId: Types.ObjectId | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const platformStaffSchema = new Schema<PlatformStaffDocument>(
  {
    roleId: { type: Schema.Types.ObjectId, ref: 'PlatformRole', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isActive: { type: Boolean, required: true, default: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

platformStaffSchema.index({ userId: 1 }, { unique: true });
platformStaffSchema.index({ roleId: 1, isActive: 1 });
platformStaffSchema.index({ isActive: 1, createdAt: -1 });

export const PlatformStaffModel = getOrCreateModel<PlatformStaffDocument>(
  'PlatformStaff',
  platformStaffSchema,
);
