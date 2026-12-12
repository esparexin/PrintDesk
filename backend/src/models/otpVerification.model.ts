import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export interface OtpVerificationDocument {
  _id: Types.ObjectId;
  email: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const otpVerificationSchema = new Schema<OtpVerificationDocument>(
  {
    email: { type: String, required: true, trim: true, lowercase: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, required: true, default: 0 },
    maxAttempts: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

otpVerificationSchema.index({ email: 1, createdAt: -1 });
otpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpVerificationModel = getOrCreateModel<OtpVerificationDocument>(
  'OtpVerification',
  otpVerificationSchema,
);
