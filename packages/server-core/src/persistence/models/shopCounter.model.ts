import { Schema, type Types } from 'mongoose';
import { registerSharedModel } from './sharedModel.js';

export interface ShopCounterDocument {
  _id: Types.ObjectId;
  shopId: Types.ObjectId;
  seq: number;
}

const shopCounterSchema = new Schema<ShopCounterDocument>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false },
);

shopCounterSchema.index({ shopId: 1 }, { unique: true });

export const ShopCounterModel = registerSharedModel<ShopCounterDocument>(
  'ShopCounter',
  shopCounterSchema,
);
