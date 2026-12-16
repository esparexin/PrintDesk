import { Types } from 'mongoose';
import { normalizeOptionalFields } from '@printdesk/server-core';
import type { OtpVerificationDocument, SessionDocument, UserDocument } from '../models/index.js';
import type { OtpRecord, SessionRecord, UserRecord } from './interfaces.js';

export function mapUserDocument(doc: UserDocument): UserRecord {
  const normalized = normalizeOptionalFields({ adminRole: doc.adminRole }, ['adminRole']);
  return {
    id: doc._id.toString(),
    email: doc.email,
    name: doc.name,
    isActive: doc.isActive,
    ...(normalized.adminRole ? { adminRole: normalized.adminRole } : {}),
  };
}

export function mapOtpDocument(doc: OtpVerificationDocument): OtpRecord {
  return {
    id: doc._id.toString(),
    email: doc.email,
    codeHash: doc.codeHash,
    attempts: doc.attempts,
    maxAttempts: doc.maxAttempts,
    expiresAt: doc.expiresAt,
    consumedAt: doc.consumedAt,
    createdAt: doc.createdAt,
  };
}

export function mapSessionDocument(doc: SessionDocument): SessionRecord {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    tokenHash: doc.tokenHash,
    csrfTokenHash: doc.csrfTokenHash,
    activeShopId: doc.activeShopId ? doc.activeShopId.toString() : null,
    expiresAt: doc.expiresAt,
    revokedAt: doc.revokedAt,
    createdAt: doc.createdAt,
  };
}

export const toOptionalObjectId = (id?: string | null) =>
  id && Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null;
