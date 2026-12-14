import {
  OFFLINE_PAYMENT_MODES,
  PAID_BILLING_CYCLES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  SUBSCRIPTION_POLICY,
} from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import type { BillingPaymentBase } from '../billingInterfaces.js';
import { registerSharedModel } from './sharedModel.js';

export interface BillingPaymentDocument extends BillingPaymentBase<Types.ObjectId> {
  _id: Types.ObjectId;
}

export const SHARED_BILLING_CHARGE_SCHEMA_FIELDS = {
  planId: { type: Schema.Types.ObjectId, ref: 'SubscriptionPlan', required: true },
  planCode: { type: String, required: true },
  planName: { type: String, required: true },
  billingCycle: { type: String, enum: PAID_BILLING_CYCLES, required: true },
  method: { type: String, enum: PAYMENT_METHODS, required: true },
  amountMinor: { type: Number, required: true, min: 1 },
  currency: { type: String, required: true, default: SUBSCRIPTION_POLICY.currency },
} as const;

const billingPaymentSchema = new Schema<BillingPaymentDocument>(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ownerEmail: { type: String, default: null },
    ...SHARED_BILLING_CHARGE_SCHEMA_FIELDS,
    status: { type: String, enum: PAYMENT_STATUSES, required: true },
    maxShopsPerOwner: { type: Number, required: true, min: 1 },
    maxStaffPerOwner: { type: Number, required: true, min: 1 },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    offlineMode: { type: String, enum: OFFLINE_PAYMENT_MODES, default: null },
    referenceNumber: { type: String, default: null },
    notes: { type: String, default: null },
    rejectedReason: { type: String, default: null },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'BillingInvoice', default: null },
    invoiceNumber: { type: String, default: null },
    receiptNumber: { type: String, default: null },
    submittedAt: { type: Date, required: true },
    verifiedAt: { type: Date, default: null },
    verifiedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false },
);

billingPaymentSchema.index({ ownerUserId: 1, createdAt: -1 });
billingPaymentSchema.index({ status: 1, createdAt: -1 });
billingPaymentSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });
billingPaymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });

export const BillingPaymentModel = registerSharedModel<BillingPaymentDocument>(
  'BillingPayment',
  billingPaymentSchema,
);
