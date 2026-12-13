import { Schema, type Types } from 'mongoose';
import { CHALLENGE_LIFECYCLE_FIELDS, getOrCreateModel } from './defineModel.js';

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
    ...CHALLENGE_LIFECYCLE_FIELDS,
  },
  { timestamps: true, versionKey: false },
);

otpVerificationSchema.index({ email: 1, createdAt: -1 });
otpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpVerificationModel = getOrCreateModel<OtpVerificationDocument>(
  'OtpVerification',
  otpVerificationSchema,
);
