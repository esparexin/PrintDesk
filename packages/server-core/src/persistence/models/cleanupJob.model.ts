import { CLEANUP_JOB_STATUSES, type CleanupJobStatus } from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { registerSharedModel } from './sharedModel.js';

export interface CleanupJobDocument {
  _id: Types.ObjectId;
  shopId: Types.ObjectId;
  orderId: Types.ObjectId;
  orderPrefix: string;
  status: CleanupJobStatus;
  attempts: number;
  nextRetryAt: Date;
  claimToken: string | null;
  leaseUntil: Date | null;
  verifiedEmpty: boolean;
  completedAt: Date | null;
  lastErrorSafe: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const cleanupJobSchema = new Schema<CleanupJobDocument>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    orderPrefix: { type: String, required: true },
    status: { type: String, enum: CLEANUP_JOB_STATUSES, required: true, default: 'PENDING' },
    attempts: { type: Number, required: true, default: 0 },
    nextRetryAt: { type: Date, required: true },
    claimToken: { type: String, default: null },
    leaseUntil: { type: Date, default: null },
    verifiedEmpty: { type: Boolean, required: true, default: false },
    completedAt: { type: Date, default: null },
    lastErrorSafe: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);

cleanupJobSchema.index({ orderId: 1 }, { unique: true });
cleanupJobSchema.index({ status: 1, nextRetryAt: 1 });
cleanupJobSchema.index({ status: 1, nextRetryAt: 1, leaseUntil: 1 });

export const CleanupJobModel = registerSharedModel<CleanupJobDocument>(
  'CleanupJob',
  cleanupJobSchema,
);
