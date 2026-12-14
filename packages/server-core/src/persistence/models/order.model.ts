import {
  FILE_EXPIRY_HOURS_OPTIONS,
  ORDER_STATUSES,
  STORAGE_CLEANUP_STATUSES,
  type FileExpiryHours,
  type OrderStatus,
  type StorageCleanupStatus,
} from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { registerSharedModel } from './sharedModel.js';

export interface OrderDocument {
  _id: Types.ObjectId;
  shopId: Types.ObjectId;
  uploadSessionId: Types.ObjectId | null;
  orderNumber: string;
  customerName: string;
  printInstructions: string;
  trackingTokenHash: string;
  status: OrderStatus;
  downloadAuthorized: boolean;
  downloadConsentUpdatedAt: Date | null;
  retentionHours: FileExpiryHours;
  uploadCompletedAt: Date;
  expiresAt: Date;
  storageCleanupStatus: StorageCleanupStatus;
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<OrderDocument>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    uploadSessionId: { type: Schema.Types.ObjectId, ref: 'UploadSession', default: null },
    orderNumber: { type: String, required: true },
    customerName: { type: String, required: true, trim: true },
    printInstructions: { type: String, default: '' },
    trackingTokenHash: { type: String, required: true },
    status: { type: String, enum: ORDER_STATUSES, required: true, default: 'RECEIVED' },
    downloadAuthorized: { type: Boolean, required: true, default: false },
    downloadConsentUpdatedAt: { type: Date, default: null },
    retentionHours: { type: Number, enum: FILE_EXPIRY_HOURS_OPTIONS, required: true },
    uploadCompletedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    storageCleanupStatus: {
      type: String,
      enum: STORAGE_CLEANUP_STATUSES,
      required: true,
      default: 'NONE',
    },
  },
  { timestamps: true, versionKey: false },
);

orderSchema.index({ shopId: 1, orderNumber: 1 }, { unique: true });
orderSchema.index({ trackingTokenHash: 1 }, { unique: true });
orderSchema.index({ uploadSessionId: 1 }, { unique: true, sparse: true });
orderSchema.index({ shopId: 1, createdAt: -1 });
orderSchema.index({ shopId: 1, updatedAt: -1 });
orderSchema.index({ shopId: 1, status: 1, createdAt: -1 });
orderSchema.index({ shopId: 1, expiresAt: 1, createdAt: -1 });
orderSchema.index({ storageCleanupStatus: 1, expiresAt: 1 });

export const OrderModel = registerSharedModel<OrderDocument>('Order', orderSchema);
