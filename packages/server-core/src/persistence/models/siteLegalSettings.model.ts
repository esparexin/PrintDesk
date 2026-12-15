import { Schema, type Types } from 'mongoose';
import type { SiteLegalSettingsFields } from '../siteLegalInterfaces.js';
import { registerSharedModel } from './sharedModel.js';

export interface SiteLegalSettingsDocument extends SiteLegalSettingsFields {
  _id: Types.ObjectId;
  key: string;
  publishedAt: Date | null;
  updatedByUserId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const nullableString = { type: String, trim: true, default: null };

const siteLegalSettingsSchema = new Schema<SiteLegalSettingsDocument>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    published: { type: Boolean, required: true, default: false },
    publishedAt: { type: Date, default: null },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    policyVersion: nullableString,
    supportEmail: nullableString,
    supportPhone: nullableString,
    supportHours: nullableString,
    businessAddress: nullableString,
    entityName: nullableString,
    jurisdiction: nullableString,
    grievanceOfficerName: nullableString,
    grievanceOfficerDesignation: nullableString,
    grievanceOfficerEmail: nullableString,
    grievanceOfficerPhone: nullableString,
    gstNote: nullableString,
    refundPolicy: nullableString,
    privacyPolicyBody: nullableString,
    termsBody: nullableString,
    customerFileProtectionBody: nullableString,
    shopOperatorAgreementBody: nullableString,
    teluguSummaryBody: nullableString,
  },
  { timestamps: true, versionKey: false },
);

export const SiteLegalSettingsModel = registerSharedModel<SiteLegalSettingsDocument>(
  'SiteLegalSettings',
  siteLegalSettingsSchema,
);
