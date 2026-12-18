import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export interface PlatformRoleDocument {
  _id: Types.ObjectId;
  key: string;
  name: string;
  description: string;
  permissions: PlatformPermission[];
  isSystem: boolean;
  isActive: boolean;
  createdByUserId: Types.ObjectId | null;
  updatedByUserId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const platformRoleSchema = new Schema<PlatformRoleDocument>(
  {
    key: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    permissions: {
      type: [String],
      enum: PLATFORM_PERMISSIONS,
      required: true,
      default: [],
    },
    isSystem: { type: Boolean, required: true, default: false },
    isActive: { type: Boolean, required: true, default: true },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false },
);

platformRoleSchema.index({ key: 1 }, { unique: true });
platformRoleSchema.index({ isActive: 1, key: 1 });

export const PlatformRoleModel = getOrCreateModel<PlatformRoleDocument>(
  'PlatformRole',
  platformRoleSchema,
);
