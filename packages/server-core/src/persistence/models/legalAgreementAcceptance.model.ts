import {
  LEGAL_DOCUMENT_KEYS,
  USER_ROLES,
  type LegalDocumentKey,
  type UserRole,
} from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import { registerSharedModel } from './sharedModel.js';

export interface LegalAgreementAcceptanceDocument {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  shopId: Types.ObjectId | null;
  role: UserRole;
  documentKey: LegalDocumentKey;
  version: string;
  contentHash: string;
  acceptedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const legalAgreementAcceptanceSchema = new Schema<LegalAgreementAcceptanceDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', default: null },
    role: { type: String, enum: USER_ROLES, required: true },
    documentKey: { type: String, enum: LEGAL_DOCUMENT_KEYS, required: true },
    version: { type: String, required: true, trim: true },
    contentHash: { type: String, required: true, trim: true },
    acceptedAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false },
);

legalAgreementAcceptanceSchema.index(
  { userId: 1, shopId: 1, role: 1, documentKey: 1, version: 1, contentHash: 1 },
  { unique: true },
);
legalAgreementAcceptanceSchema.index({ userId: 1, shopId: 1, acceptedAt: -1 });

export const LegalAgreementAcceptanceModel = registerSharedModel<LegalAgreementAcceptanceDocument>(
  'LegalAgreementAcceptance',
  legalAgreementAcceptanceSchema,
);
