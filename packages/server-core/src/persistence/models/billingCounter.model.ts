import { Schema, type Types } from 'mongoose';
import { registerSharedModel } from './sharedModel.js';

export interface BillingCounterDocument {
  _id: Types.ObjectId;
  key: string;
  seq: number;
}

const billingCounterSchema = new Schema<BillingCounterDocument>(
  {
    key: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false },
);

billingCounterSchema.index({ key: 1 }, { unique: true });

export const BillingCounterModel = registerSharedModel<BillingCounterDocument>(
  'BillingCounter',
  billingCounterSchema,
);
