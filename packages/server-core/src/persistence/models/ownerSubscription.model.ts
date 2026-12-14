import { BILLING_CYCLES, SUBSCRIPTION_POLICY, SUBSCRIPTION_STATUSES } from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import type { OwnerSubscriptionBase } from '../subscriptionInterfaces.js';
import { registerSharedModel } from './sharedModel.js';

export interface OwnerSubscriptionDocument extends OwnerSubscriptionBase<Types.ObjectId> {
  _id: Types.ObjectId;
}

const ownerSubscriptionSchema = new Schema<OwnerSubscriptionDocument>(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    planId: { type: Schema.Types.ObjectId, ref: 'SubscriptionPlan', default: null },
    planCode: { type: String, default: null },
    planName: { type: String, required: true, default: 'Free Trial' },
    status: { type: String, enum: SUBSCRIPTION_STATUSES, required: true, default: 'TRIAL' },
    billingCycle: { type: String, enum: BILLING_CYCLES, required: true, default: 'TRIAL' },
    currency: { type: String, required: true, default: SUBSCRIPTION_POLICY.currency },
    lockedPriceMinor: { type: Number, default: null },
    maxShopsPerOwner: {
      type: Number,
      required: true,
      min: 1,
      default: SUBSCRIPTION_POLICY.defaultTrialMaxShopsPerOwner,
    },
    maxStaffPerOwner: {
      type: Number,
      required: true,
      min: 1,
      default: SUBSCRIPTION_POLICY.defaultTrialMaxStaffPerOwner,
    },
    trialStartedAt: { type: Date, required: true },
    trialEndsAt: { type: Date, required: true },
    currentPeriodStart: { type: Date, default: null },
    currentPeriodEnd: { type: Date, default: null },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false },
);

ownerSubscriptionSchema.index({ ownerUserId: 1 }, { unique: true });
ownerSubscriptionSchema.index({ status: 1, trialEndsAt: 1, currentPeriodEnd: 1 });

export const OwnerSubscriptionModel = registerSharedModel<OwnerSubscriptionDocument>(
  'OwnerSubscription',
  ownerSubscriptionSchema,
);
