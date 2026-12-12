import { Types } from 'mongoose';
import {
  CleanupJobModel,
  OrderFileModel,
  OrderModel,
  type CleanupJobDocument,
  type OrderDocument,
} from './models/index.js';
import { isMongoDuplicateKey } from './models/sharedModel.js';
import type { CleanupJobRecord, CleanupJobRepository } from './orderInterfaces.js';
import { mapOrderRecord } from './orderMappers.js';

function mapCleanupJob(doc: CleanupJobDocument): CleanupJobRecord {
  return {
    id: doc._id.toString(),
    shopId: doc.shopId.toString(),
    orderId: doc.orderId.toString(),
    orderPrefix: doc.orderPrefix,
    status: doc.status,
    attempts: doc.attempts,
    nextRetryAt: doc.nextRetryAt,
    verifiedEmpty: doc.verifiedEmpty,
    completedAt: doc.completedAt,
    lastErrorSafe: doc.lastErrorSafe,
  };
}

export function createMongoCleanupJobRepository(): CleanupJobRepository {
  return {
    async listExpiredOrdersNeedingCleanup(now, limit) {
      const docs = await OrderModel.find({
        storageCleanupStatus: { $in: ['NONE', 'FAILED'] },
        expiresAt: { $lte: now },
      })
        .sort({ expiresAt: 1 })
        .limit(limit)
        .lean<OrderDocument[]>();
      return docs.map(mapOrderRecord);
    },

    async enqueueCleanupJobIdempotent(input) {
      const shopObjectId = new Types.ObjectId(input.shopId);
      const orderObjectId = new Types.ObjectId(input.orderId);

      let job: CleanupJobDocument | null;
      try {
        job = await CleanupJobModel.findOneAndUpdate(
          { orderId: orderObjectId },
          {
            $setOnInsert: {
              shopId: shopObjectId,
              orderId: orderObjectId,
              orderPrefix: input.orderPrefix,
              status: 'PENDING',
              attempts: 0,
              nextRetryAt: input.runAt,
              verifiedEmpty: false,
              completedAt: null,
              lastErrorSafe: null,
            },
          },
          { upsert: true, returnDocument: 'after' },
        ).lean<CleanupJobDocument | null>();
      } catch (error) {
        if (!isMongoDuplicateKey(error)) throw error;
        job = await CleanupJobModel.findOne({
          orderId: orderObjectId,
        }).lean<CleanupJobDocument | null>();
      }

      if (!job) {
        throw new Error('Failed to create or retrieve cleanup job');
      }

      await OrderModel.updateOne(
        { _id: orderObjectId, shopId: shopObjectId, storageCleanupStatus: 'NONE' },
        { $set: { storageCleanupStatus: 'PENDING' } },
      );

      return mapCleanupJob(job);
    },

    async claimDueCleanupJobs(now, limit) {
      const docs = await CleanupJobModel.find({
        status: { $in: ['PENDING', 'RETRYING'] },
        nextRetryAt: { $lte: now },
      })
        .sort({ nextRetryAt: 1 })
        .limit(limit)
        .lean<CleanupJobDocument[]>();
      return docs.map(mapCleanupJob);
    },

    async recordCleanupRetry(jobId, errorSafe, nextRetryAt) {
      if (!Types.ObjectId.isValid(jobId)) return;
      await CleanupJobModel.updateOne(
        { _id: new Types.ObjectId(jobId), status: { $ne: 'COMPLETED' } },
        {
          $inc: { attempts: 1 },
          $set: {
            status: 'RETRYING',
            nextRetryAt,
            verifiedEmpty: false,
            lastErrorSafe: errorSafe,
          },
        },
      );
    },

    async markCleanupVerified(jobId, orderId, completedAt) {
      if (!Types.ObjectId.isValid(jobId) || !Types.ObjectId.isValid(orderId)) return;
      const orderObjectId = new Types.ObjectId(orderId);
      await CleanupJobModel.updateOne(
        { _id: new Types.ObjectId(jobId) },
        {
          $set: {
            status: 'COMPLETED',
            verifiedEmpty: true,
            completedAt,
            lastErrorSafe: null,
          },
        },
      );
      await OrderModel.updateOne(
        { _id: orderObjectId },
        { $set: { storageCleanupStatus: 'VERIFIED' } },
      );
      await OrderFileModel.updateMany(
        { orderId: orderObjectId },
        { $set: { storageKey: null, stagingKey: null } },
      );
    },
  };
}
