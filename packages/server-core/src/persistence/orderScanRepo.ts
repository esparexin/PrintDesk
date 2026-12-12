import { Types } from 'mongoose';
import {
  OrderEventModel,
  OrderFileModel,
  OrderModel,
  type OrderDocument,
  type OrderEventDocument,
  type OrderFileDocument,
} from './models/index.js';
import type { OrderRepository } from './orderInterfaces.js';
import { mapOrderEvent, mapOrderFile, mapOrderRecord } from './orderMappers.js';

export const mongoOrderEventAndScanMethods: Pick<
  OrderRepository,
  | 'transitionOrderStatusScoped'
  | 'listOrderEventsScoped'
  | 'listPendingScanFiles'
  | 'claimPendingScanFileAtomically'
  | 'recordFileScanRetry'
  | 'updateFileScanOutcome'
> = {
  async transitionOrderStatusScoped(input) {
    if (!Types.ObjectId.isValid(input.shopId) || !Types.ObjectId.isValid(input.orderId)) {
      return null;
    }
    const shopObjectId = new Types.ObjectId(input.shopId);
    const orderObjectId = new Types.ObjectId(input.orderId);
    const current = await OrderModel.findOne({
      _id: orderObjectId,
      shopId: shopObjectId,
    }).lean<OrderDocument | null>();
    if (!current) return null;

    const updated = await OrderModel.findOneAndUpdate(
      { _id: orderObjectId, shopId: shopObjectId },
      { $set: { status: input.toStatus } },
      { returnDocument: 'after' },
    ).lean<OrderDocument | null>();
    if (!updated) return null;

    await OrderEventModel.create({
      shopId: shopObjectId,
      orderId: orderObjectId,
      actorType: input.actorType,
      actorUserId: input.actorUserId ? new Types.ObjectId(input.actorUserId) : null,
      fromStatus: current.status,
      toStatus: input.toStatus,
    });

    return mapOrderRecord(updated);
  },

  async listOrderEventsScoped(shopId, orderId) {
    if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(orderId)) return [];
    const docs = await OrderEventModel.find({
      shopId: new Types.ObjectId(shopId),
      orderId: new Types.ObjectId(orderId),
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean<OrderEventDocument[]>();
    return docs.map(mapOrderEvent);
  },

  async listPendingScanFiles(limit) {
    const docs = await OrderFileModel.find({ scanStatus: 'PENDING_SCAN' })
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean<OrderFileDocument[]>();
    return docs.map(mapOrderFile);
  },

  async claimPendingScanFileAtomically(input) {
    const doc = await OrderFileModel.findOneAndUpdate(
      {
        scanStatus: 'PENDING_SCAN',
        $and: [
          { $or: [{ nextScanRetryAt: null }, { nextScanRetryAt: { $lte: input.now } }] },
          { $or: [{ scanLeaseUntil: null }, { scanLeaseUntil: { $lte: input.now } }] },
        ],
      },
      {
        $set: {
          scanClaimToken: input.claimToken,
          scanLeaseUntil: input.leaseUntil,
        },
      },
      { sort: { createdAt: 1, _id: 1 }, returnDocument: 'after' },
    ).lean<OrderFileDocument | null>();
    return doc ? mapOrderFile(doc) : null;
  },

  async recordFileScanRetry(input) {
    if (!Types.ObjectId.isValid(input.fileId) || !Types.ObjectId.isValid(input.shopId)) {
      return 'CLAIM_LOST';
    }
    const updated = await OrderFileModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(input.fileId),
        shopId: new Types.ObjectId(input.shopId),
        scanStatus: 'PENDING_SCAN',
        scanClaimToken: input.claimToken,
      },
      {
        $inc: { scanAttempts: 1 },
        $set: {
          scanClaimToken: null,
          scanLeaseUntil: null,
          nextScanRetryAt: input.nextRetryAt,
          failureReason: input.failureReason,
        },
      },
      { returnDocument: 'after' },
    ).lean<OrderFileDocument | null>();
    if (!updated) return 'CLAIM_LOST';
    if ((updated.scanAttempts ?? 0) >= input.maxAttempts) {
      await OrderFileModel.updateOne(
        { _id: updated._id, scanStatus: 'PENDING_SCAN' },
        { $set: { scanStatus: 'FAILED', nextScanRetryAt: null } },
      );
      return 'EXHAUSTED';
    }
    return 'RETRY_SCHEDULED';
  },

  async updateFileScanOutcome(input) {
    if (!Types.ObjectId.isValid(input.fileId) || !Types.ObjectId.isValid(input.shopId)) {
      return null;
    }
    const patch: Record<string, unknown> = {
      scanStatus: input.scanStatus,
      scanClaimToken: null,
      scanLeaseUntil: null,
      nextScanRetryAt: null,
    };
    if (input.stage !== undefined) patch['stage'] = input.stage;
    if (input.storageKey !== undefined) patch['storageKey'] = input.storageKey;
    if (input.stagingKey !== undefined) patch['stagingKey'] = input.stagingKey;
    if (input.failureReason !== undefined) patch['failureReason'] = input.failureReason;

    const filter: Record<string, unknown> = {
      _id: new Types.ObjectId(input.fileId),
      shopId: new Types.ObjectId(input.shopId),
    };
    if (input.expectedClaimToken !== undefined) {
      filter['scanClaimToken'] = input.expectedClaimToken;
    }

    const updated = await OrderFileModel.findOneAndUpdate(
      filter,
      { $set: patch },
      { returnDocument: 'after' },
    ).lean<OrderFileDocument | null>();
    return updated ? mapOrderFile(updated) : null;
  },
};
