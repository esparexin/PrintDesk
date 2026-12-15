import { REDACTED_CUSTOMER_NAME } from '@printdesk/contracts';
import { Types } from 'mongoose';
import { createConflictError } from '../errors.js';
import { UploadSessionModel, type UploadSessionDocument } from './models/index.js';
import { isMongoDuplicateKey } from './models/sharedModel.js';
import type { UploadSessionRecord, UploadSessionRepository } from './orderInterfaces.js';

function mapUploadSession(doc: UploadSessionDocument): UploadSessionRecord {
  return {
    id: doc._id.toString(),
    shopId: doc.shopId.toString(),
    idempotencyKey: doc.idempotencyKey,
    requestFingerprint: doc.requestFingerprint,
    customerName: doc.customerName,
    printInstructions: doc.printInstructions,
    expiryHours: doc.expiryHours,
    downloadAuthorized: Boolean(doc.downloadAuthorized),
    status: doc.status,
    expectedFiles: doc.expectedFiles.map((f) => ({
      clientFileId: f.clientFileId,
      uploadId: f.uploadId,
      assetId: f.assetId,
      originalFilename: f.originalFilename,
      extension: f.extension,
      mimeType: f.mimeType,
      declaredSizeBytes: f.declaredSizeBytes,
      stagingKey: f.stagingKey,
    })),
    orderId: doc.orderId ? doc.orderId.toString() : null,
    commitIdempotencyKey: doc.commitIdempotencyKey ?? null,
    recoveryTokenCiphertext: doc.recoveryTokenCiphertext ?? null,
    expiresAt: doc.expiresAt,
    completedAt: doc.completedAt,
    createdAt: doc.createdAt,
  };
}

async function updateSessionAtomically(
  shopId: string,
  sessionId: string,
  extraFilter: Record<string, unknown>,
  setFields: Record<string, unknown>,
): Promise<UploadSessionRecord | null> {
  if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(sessionId)) return null;
  const updated = await UploadSessionModel.findOneAndUpdate(
    { _id: new Types.ObjectId(sessionId), shopId: new Types.ObjectId(shopId), ...extraFilter },
    { $set: setFields },
    { returnDocument: 'after' },
  ).lean<UploadSessionDocument | null>();
  return updated ? mapUploadSession(updated) : null;
}

export function createMongoUploadSessionRepository(): UploadSessionRepository {
  return {
    async createOrReuseUploadSession(input) {
      const shopObjectId = new Types.ObjectId(input.shopId);
      const now = input.now ?? new Date();
      try {
        const created = await UploadSessionModel.create({
          shopId: shopObjectId,
          idempotencyKey: input.idempotencyKey,
          requestFingerprint: input.requestFingerprint,
          customerName: input.customerName,
          printInstructions: input.printInstructions,
          expiryHours: input.expiryHours,
          downloadAuthorized: Boolean(input.downloadAuthorized),
          status: 'INITIATED',
          expectedFiles: input.expectedFiles,
          orderId: null,
          commitIdempotencyKey: null,
          recoveryTokenCiphertext: null,
          expiresAt: input.expiresAt,
          completedAt: null,
        });
        return { session: mapUploadSession(created), reused: false };
      } catch (error) {
        if (!isMongoDuplicateKey(error)) throw error;
        const existing = await UploadSessionModel.findOne({
          shopId: shopObjectId,
          idempotencyKey: input.idempotencyKey,
        }).lean<UploadSessionDocument | null>();

        if (
          existing &&
          existing.status === 'INITIATED' &&
          existing.requestFingerprint === input.requestFingerprint &&
          existing.expiresAt.getTime() > now.getTime()
        ) {
          return { session: mapUploadSession(existing), reused: true };
        }
        throw createConflictError('Idempotency key has already been used for another upload');
      }
    },

    async findUploadSessionById(shopId, sessionId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(sessionId)) return null;
      const doc = await UploadSessionModel.findOne({
        _id: new Types.ObjectId(sessionId),
        shopId: new Types.ObjectId(shopId),
      }).lean<UploadSessionDocument | null>();
      return doc ? mapUploadSession(doc) : null;
    },

    async completeUploadSessionAtomically(shopId, sessionId, orderId, now) {
      if (!Types.ObjectId.isValid(orderId)) return null;
      return updateSessionAtomically(
        shopId,
        sessionId,
        { status: 'INITIATED', expiresAt: { $gt: now } },
        { status: 'COMPLETED', orderId: new Types.ObjectId(orderId), completedAt: now },
      );
    },

    async beginUploadSessionCommit(
      shopId,
      sessionId,
      commitIdempotencyKey,
      now,
      recoveryTokenCiphertext,
    ) {
      const updateFields: Record<string, unknown> = { status: 'COMMITTING', commitIdempotencyKey };
      if (recoveryTokenCiphertext !== undefined) {
        updateFields['recoveryTokenCiphertext'] = recoveryTokenCiphertext;
      }
      return updateSessionAtomically(
        shopId,
        sessionId,
        { status: 'INITIATED', expiresAt: { $gt: now } },
        updateFields,
      );
    },

    async rollbackUploadSessionCommit(shopId, sessionId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(sessionId)) return;
      await UploadSessionModel.updateOne(
        {
          _id: new Types.ObjectId(sessionId),
          shopId: new Types.ObjectId(shopId),
          status: 'COMMITTING',
        },
        { $set: { status: 'INITIATED', commitIdempotencyKey: null } },
      );
    },

    async finalizeUploadSessionCommit(shopId, sessionId, orderId, recoveryTokenCiphertext, now) {
      if (!Types.ObjectId.isValid(orderId)) return null;
      return updateSessionAtomically(
        shopId,
        sessionId,
        { status: 'COMMITTING' },
        {
          status: 'COMPLETED',
          orderId: new Types.ObjectId(orderId),
          recoveryTokenCiphertext,
          completedAt: now,
        },
      );
    },

    async countActiveUploadSessionsForShop(shopId, now) {
      if (!Types.ObjectId.isValid(shopId)) return 0;
      return UploadSessionModel.countDocuments({
        shopId: new Types.ObjectId(shopId),
        status: { $in: ['INITIATED', 'COMMITTING'] },
        expiresAt: { $gt: now },
      });
    },

    async listExpiredOpenUploadSessions(now, limit) {
      const docs = await UploadSessionModel.find({
        status: { $in: ['INITIATED', 'COMMITTING'] },
        expiresAt: { $lte: now },
      })
        .sort({ expiresAt: 1 })
        .limit(limit)
        .lean<UploadSessionDocument[]>();
      return docs.map(mapUploadSession);
    },

    async markUploadSessionStatus(sessionId, status, completedAt) {
      if (!Types.ObjectId.isValid(sessionId)) return;
      const updateFields: Record<string, unknown> = { status };
      if (status === 'EXPIRED') {
        updateFields['customerName'] = REDACTED_CUSTOMER_NAME;
        updateFields['printInstructions'] = '';
        updateFields['recoveryTokenCiphertext'] = null;
        updateFields['expectedFiles'] = [];
        updateFields['purgeAt'] = completedAt ?? new Date();
      }
      await UploadSessionModel.updateOne(
        { _id: new Types.ObjectId(sessionId) },
        { $set: updateFields },
      );
    },
  };
}
