import { PLAN_STATUSES, SUBSCRIPTION_POLICY } from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import type { SubscriptionPlanBase } from '../subscriptionInterfaces.js';
import { registerSharedModel } from './sharedModel.js';

export interface SubscriptionPlanDocument extends SubscriptionPlanBase<Types.ObjectId> {
  _id: Types.ObjectId;
}

const subscriptionPlanSchema = new Schema<SubscriptionPlanDocument>(
  {
    code: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    status: { type: String, enum: PLAN_STATUSES, required: true, default: 'DRAFT' },
    currency: { type: String, required: true, default: SUBSCRIPTION_POLICY.currency },
    monthlyPriceMinor: { type: Number, required: true, min: 1 },
    yearlyPriceMinor: { type: Number, required: true, min: 1 },
    maxShopsPerOwner: { type: Number, required: true, min: 1 },
    maxStaffPerOwner: { type: Number, required: true, min: 1 },
    publishedAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, versionKey: false },
);

subscriptionPlanSchema.index({ code: 1 }, { unique: true });
subscriptionPlanSchema.index({ status: 1, createdAt: -1 });

export const SubscriptionPlanModel = registerSharedModel<SubscriptionPlanDocument>(
  'SubscriptionPlan',
  subscriptionPlanSchema,
);
