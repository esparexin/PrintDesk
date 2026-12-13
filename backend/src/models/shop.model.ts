import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export interface ShopDocument {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  isActive: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const shopSchema = new Schema<ShopDocument>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true },
    isActive: { type: Boolean, required: true, default: true },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

shopSchema.index({ slug: 1 }, { unique: true });

export const ShopModel = getOrCreateModel<ShopDocument>('Shop', shopSchema);
