import { buildRedactedFilename, REDACTED_CUSTOMER_NAME } from '@printdesk/contracts';
import { Types } from 'mongoose';
import {
  CleanupJobModel,
  OrderFileModel,
  OrderModel,
  UploadSessionModel,
  type CleanupJobDocument,
  type OrderDocument,
  type OrderFileDocument,
} from './models/index.js';
import { isMongoDuplicateKey } from './models/sharedModel.js';
import type { CleanupJobRecord, CleanupJobRepository } from './cleanupInterfaces.js';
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
    claimToken: doc.claimToken ?? null,
    leaseUntil: doc.leaseUntil ?? null,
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
              claimToken: null,
              leaseUntil: null,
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

      if (job.status === 'PENDING' && input.runAt.getTime() < job.nextRetryAt.getTime()) {
        await CleanupJobModel.updateOne(
          { _id: job._id, status: 'PENDING' },
          { $set: { nextRetryAt: input.runAt } },
        );
        job = { ...job, nextRetryAt: input.runAt };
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

    async claimDueCleanupJobAtomically(now, leaseUntil, claimToken) {
      const doc = await CleanupJobModel.findOneAndUpdate(
        {
          status: { $in: ['PENDING', 'RETRYING'] },
          nextRetryAt: { $lte: now },
          $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }],
        },
        { $set: { claimToken, leaseUntil } },
        { sort: { nextRetryAt: 1, _id: 1 }, returnDocument: 'after' },
      ).lean<CleanupJobDocument | null>();
      return doc ? mapCleanupJob(doc) : null;
    },

    async recordCleanupRetry(jobId, errorSafe, nextRetryAt, expectedClaimToken) {
      if (!Types.ObjectId.isValid(jobId)) return false;
      const filter: Record<string, unknown> = {
        _id: new Types.ObjectId(jobId),
        status: { $ne: 'COMPLETED' },
      };
      if (expectedClaimToken !== undefined) filter['claimToken'] = expectedClaimToken;
      const res = await CleanupJobModel.updateOne(filter, {
        $inc: { attempts: 1 },
        $set: {
          status: 'RETRYING',
          nextRetryAt,
          claimToken: null,
          leaseUntil: null,
          verifiedEmpty: false,
          lastErrorSafe: errorSafe,
        },
      });
      return res.matchedCount > 0;
    },

    async markCleanupVerified(jobId, orderId, completedAt, expectedClaimToken) {
      if (!Types.ObjectId.isValid(jobId) || !Types.ObjectId.isValid(orderId)) return false;
      const filter: Record<string, unknown> = { _id: new Types.ObjectId(jobId) };
      if (expectedClaimToken !== undefined) filter['claimToken'] = expectedClaimToken;
      const completedJob = await CleanupJobModel.findOneAndUpdate(
        filter,
        {
          $set: {
            status: 'COMPLETED',
            claimToken: null,
            leaseUntil: null,
            verifiedEmpty: true,
            completedAt,
            lastErrorSafe: null,
          },
        },
        { returnDocument: 'after' },
      )
        .select({ shopId: 1 })
        .lean<Pick<CleanupJobDocument, 'shopId'> | null>();
      if (!completedJob) return false;

      const orderObjectId = new Types.ObjectId(orderId);
      await OrderModel.updateOne(
        { _id: orderObjectId },
        {
          $set: {
            storageCleanupStatus: 'VERIFIED',
            customerName: REDACTED_CUSTOMER_NAME,
            printInstructions: '',
          },
        },
      );
      const orderFiles = await OrderFileModel.find({
        shopId: completedJob.shopId,
        orderId: orderObjectId,
      })
        .select({ _id: 1, extension: 1 })
        .lean<Array<Pick<OrderFileDocument, '_id' | 'extension'>>>();
      if (orderFiles.length > 0) {
        await OrderFileModel.bulkWrite(
          orderFiles.map((file) => ({
            updateOne: {
              filter: { _id: file._id },
              update: {
                $set: {
                  storageKey: null,
                  stagingKey: null,
                  originalFilename: buildRedactedFilename(file.extension),
                },
              },
            },
          })),
        );
      }
      await UploadSessionModel.updateMany(
        { orderId: orderObjectId },
        {
          $set: {
            customerName: REDACTED_CUSTOMER_NAME,
            printInstructions: '',
            recoveryTokenCiphertext: null,
            expectedFiles: [],
            purgeAt: completedAt,
          },
        },
      );
      return true;
    },
  };
}
