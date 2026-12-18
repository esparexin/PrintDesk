import { Schema, type Types } from 'mongoose';
import { getOrCreateModel } from './defineModel.js';

export type AuditActorScope = 'PLATFORM' | 'SHOP' | 'SYSTEM';

export interface AuditLogDocument {
  _id: Types.ObjectId;
  shopId: Types.ObjectId | null;
  actorUserId: Types.ObjectId | null;
  actorRole?: string | null;
  actorScope?: AuditActorScope | null;
  orderId?: string | null;
  fileId?: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  createdAt: Date;
}

const auditLogSchema = new Schema<AuditLogDocument>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', default: null },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: { type: String, default: null },
    actorScope: { type: String, enum: ['PLATFORM', 'SHOP', 'SYSTEM'], default: null },
    orderId: { type: String, default: null },
    fileId: { type: String, default: null },
    action: { type: String, required: true },
    targetType: { type: String, required: true },
    targetId: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

auditLogSchema.index({ shopId: 1, createdAt: -1 });
auditLogSchema.index({ actorUserId: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1, _id: -1 });

export const AuditLogModel = getOrCreateModel<AuditLogDocument>('AuditLog', auditLogSchema);
