import { SHOP_LOGO_POLICY, type ShopLogoMimeType } from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export interface ShopAddressDocument {
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  district?: string;
  state?: string;
  pinCode?: string;
}

export interface ShopLogoDocument {
  assetKey: string;
  assetId: string;
  mimeType: ShopLogoMimeType;
  updatedAt: Date;
}

export interface ShopDocument {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  isActive: boolean;
  archivedAt: Date | null;
  deletedAt?: Date | null;
  businessOwnerName?: string;
  contactPhone?: string;
  businessEmail?: string;
  whatsappNumber?: string;
  address?: ShopAddressDocument;
  logo?: ShopLogoDocument;
  createdAt: Date;
  updatedAt: Date;
}

const shopAddressSchema = new Schema<ShopAddressDocument>(
  {
    addressLine1: { type: String, trim: true },
    addressLine2: { type: String, trim: true },
    city: { type: String, trim: true },
    district: { type: String, trim: true },
    state: { type: String, trim: true },
    pinCode: { type: String, trim: true },
  },
  { _id: false },
);

const shopLogoSchema = new Schema<ShopLogoDocument>(
  {
    assetKey: { type: String, required: true },
    assetId: { type: String, required: true },
    mimeType: { type: String, enum: SHOP_LOGO_POLICY.allowedMimeTypes, required: true },
    updatedAt: { type: Date, required: true },
  },
  { _id: false },
);

const shopSchema = new Schema<ShopDocument>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true },
    isActive: { type: Boolean, required: true, default: true },
    archivedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
    businessOwnerName: { type: String, trim: true },
    contactPhone: { type: String, trim: true },
    businessEmail: { type: String, trim: true, lowercase: true },
    whatsappNumber: { type: String, trim: true },
    address: { type: shopAddressSchema },
    logo: { type: shopLogoSchema },
  },
  { timestamps: true, versionKey: false },
);

shopSchema.index({ slug: 1 }, { unique: true });
shopSchema.index({ deletedAt: 1 });

export const ShopModel = getOrCreateModel<ShopDocument>('Shop', shopSchema);
