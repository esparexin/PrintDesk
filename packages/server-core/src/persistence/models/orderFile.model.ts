import {
  ASSET_SCAN_STATUSES,
  ORDER_ASSET_STAGES,
  SUPPORTED_UPLOAD_MIME_TYPES,
  TARGET_V1_FILE_EXTENSIONS,
} from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import type { OrderFileCoreFields } from '../orderInterfaces.js';
import { registerSharedModel } from './sharedModel.js';

export interface OrderFileDocument extends OrderFileCoreFields {
  _id: Types.ObjectId;
  shopId: Types.ObjectId;
  orderId: Types.ObjectId;
  updatedAt: Date;
}

const orderFileSchema = new Schema<OrderFileDocument>(
  {
    assetId: { type: String, required: true },
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    uploadId: { type: String, required: true },
    originalFilename: { type: String, required: true },
    extension: { type: String, enum: TARGET_V1_FILE_EXTENSIONS, required: true },
    mimeType: { type: String, enum: SUPPORTED_UPLOAD_MIME_TYPES, required: true },
    sizeBytes: { type: Number, required: true },
    stage: { type: String, enum: [...ORDER_ASSET_STAGES, null], default: null },
    storageKey: { type: String, default: null },
    stagingKey: { type: String, default: null },
    eTag: { type: String, default: null },
    versionId: { type: String, default: null },
    scanStatus: {
      type: String,
      enum: ASSET_SCAN_STATUSES,
      required: true,
      default: 'PENDING_SCAN',
    },
    scanAttempts: { type: Number, required: true, default: 0 },
    scanClaimToken: { type: String, default: null },
    scanLeaseUntil: { type: Date, default: null },
    nextScanRetryAt: { type: Date, default: null },
    failureReason: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);

orderFileSchema.index({ assetId: 1 }, { unique: true });
orderFileSchema.index({ shopId: 1, orderId: 1, createdAt: 1 });
orderFileSchema.index({ shopId: 1, updatedAt: -1 });
orderFileSchema.index({ scanStatus: 1, createdAt: 1 });
orderFileSchema.index({ scanStatus: 1, nextScanRetryAt: 1, scanLeaseUntil: 1 });

export const OrderFileModel = registerSharedModel<OrderFileDocument>('OrderFile', orderFileSchema);
