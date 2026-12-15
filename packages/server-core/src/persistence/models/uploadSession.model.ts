import {
  FILE_EXPIRY_HOURS_OPTIONS,
  SUPPORTED_UPLOAD_MIME_TYPES,
  TARGET_V1_FILE_EXTENSIONS,
  UPLOAD_SESSION_STATUSES,
  type FileExpiryHours,
  type SupportedUploadMimeType,
  type TargetV1FileExtension,
  type UploadSessionStatus,
} from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { registerSharedModel } from './sharedModel.js';

export interface ExpectedUploadFileSubdoc {
  clientFileId: string;
  uploadId: string;
  assetId: string;
  originalFilename: string;
  extension: TargetV1FileExtension;
  mimeType: SupportedUploadMimeType;
  declaredSizeBytes: number;
  stagingKey: string;
}

export interface UploadSessionDocument {
  _id: Types.ObjectId;
  shopId: Types.ObjectId;
  idempotencyKey: string;
  requestFingerprint: string;
  customerName: string;
  printInstructions: string;
  expiryHours: FileExpiryHours;
  downloadAuthorized: boolean;
  status: UploadSessionStatus;
  expectedFiles: ExpectedUploadFileSubdoc[];
  orderId: Types.ObjectId | null;
  commitIdempotencyKey: string | null;
  recoveryTokenCiphertext: string | null;
  expiresAt: Date;
  completedAt: Date | null;
  purgeAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const expectedFileSchema = new Schema<ExpectedUploadFileSubdoc>(
  {
    clientFileId: { type: String, required: true },
    uploadId: { type: String, required: true },
    assetId: { type: String, required: true },
    originalFilename: { type: String, required: true },
    extension: { type: String, enum: TARGET_V1_FILE_EXTENSIONS, required: true },
    mimeType: { type: String, enum: SUPPORTED_UPLOAD_MIME_TYPES, required: true },
    declaredSizeBytes: { type: Number, required: true },
    stagingKey: { type: String, required: true },
  },
  { _id: false },
);

const uploadSessionSchema = new Schema<UploadSessionDocument>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    idempotencyKey: { type: String, required: true },
    requestFingerprint: { type: String, required: true },
    customerName: { type: String, required: true, trim: true },
    printInstructions: { type: String, default: '' },
    expiryHours: { type: Number, enum: FILE_EXPIRY_HOURS_OPTIONS, required: true },
    downloadAuthorized: { type: Boolean, required: true, default: false },
    status: { type: String, enum: UPLOAD_SESSION_STATUSES, required: true, default: 'INITIATED' },
    expectedFiles: { type: [expectedFileSchema], required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    commitIdempotencyKey: { type: String, default: null },
    recoveryTokenCiphertext: { type: String, default: null },
    expiresAt: { type: Date, required: true },
    completedAt: { type: Date, default: null },
    purgeAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

uploadSessionSchema.index({ shopId: 1, idempotencyKey: 1 }, { unique: true });
uploadSessionSchema.index({ shopId: 1, status: 1, expiresAt: 1 });
uploadSessionSchema.index({ status: 1, expiresAt: 1 });
uploadSessionSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export const UploadSessionModel = registerSharedModel<UploadSessionDocument>(
  'UploadSession',
  uploadSessionSchema,
);
