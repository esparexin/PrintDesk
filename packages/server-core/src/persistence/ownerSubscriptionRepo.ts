import { computeTrialWindow, SUBSCRIPTION_POLICY } from '@printdesk/contracts';
import { Types } from 'mongoose';
import { OwnerSubscriptionModel, type OwnerSubscriptionDocument } from './models/index.js';
import type {
  OwnerSubscriptionRecord,
  OwnerSubscriptionRepository,
  UpdateOwnerSubscriptionRecordPatch,
} from './subscriptionInterfaces.js';

function mapOwnerSubscriptionRecord(doc: OwnerSubscriptionDocument): OwnerSubscriptionRecord {
  return {
    id: doc._id.toString(),
    ownerUserId: doc.ownerUserId.toString(),
    planId: doc.planId ? doc.planId.toString() : null,
    planCode: doc.planCode,
    planName: doc.planName,
    status: doc.status,
    billingCycle: doc.billingCycle,
    currency: doc.currency,
    lockedPriceMinor: doc.lockedPriceMinor,
    maxShopsPerOwner: doc.maxShopsPerOwner,
    maxStaffPerOwner: doc.maxStaffPerOwner,
    trialStartedAt: doc.trialStartedAt,
    trialEndsAt: doc.trialEndsAt,
    currentPeriodStart: doc.currentPeriodStart,
    currentPeriodEnd: doc.currentPeriodEnd,
    updatedByUserId: doc.updatedByUserId ? doc.updatedByUserId.toString() : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function createMongoOwnerSubscriptionRepository(): OwnerSubscriptionRepository {
  return {
    async findByOwnerUserId(ownerUserId) {
      if (!Types.ObjectId.isValid(ownerUserId)) return null;
      const doc = await OwnerSubscriptionModel.findOne({
        ownerUserId: new Types.ObjectId(ownerUserId),
      }).lean<OwnerSubscriptionDocument | null>();
      return doc ? mapOwnerSubscriptionRecord(doc) : null;
    },

    async listByOwnerUserIds(ownerUserIds) {
      const objectIds = ownerUserIds
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));
      if (objectIds.length === 0) return [];
      const docs = await OwnerSubscriptionModel.find({
        ownerUserId: { $in: objectIds },
      }).lean<OwnerSubscriptionDocument[]>();
      return docs.map(mapOwnerSubscriptionRecord);
    },

    async listAll() {
      const docs = await OwnerSubscriptionModel.find({})
        .sort({ updatedAt: -1, _id: -1 })
        .lean<OwnerSubscriptionDocument[]>();
      return docs.map(mapOwnerSubscriptionRecord);
    },

    async ensureTrialForOwner(ownerUserId, now = new Date()) {
      const { trialStartedAt, trialEndsAt } = computeTrialWindow(now);
      const doc = await OwnerSubscriptionModel.findOneAndUpdate(
        { ownerUserId: new Types.ObjectId(ownerUserId) },
        {
          $setOnInsert: {
            ownerUserId: new Types.ObjectId(ownerUserId),
            planId: null,
            planCode: null,
            planName: 'Free Trial',
            status: 'TRIAL',
            billingCycle: 'TRIAL',
            currency: SUBSCRIPTION_POLICY.currency,
            lockedPriceMinor: null,
            maxShopsPerOwner: SUBSCRIPTION_POLICY.defaultTrialMaxShopsPerOwner,
            maxStaffPerOwner: SUBSCRIPTION_POLICY.defaultTrialMaxStaffPerOwner,
            trialStartedAt,
            trialEndsAt,
            currentPeriodStart: null,
            currentPeriodEnd: null,
            updatedByUserId: null,
          },
        },
        { upsert: true, returnDocument: 'after' },
      ).lean<OwnerSubscriptionDocument>();
      return mapOwnerSubscriptionRecord(doc);
    },

    async updateForOwner(ownerUserId, patch: UpdateOwnerSubscriptionRecordPatch) {
      if (!Types.ObjectId.isValid(ownerUserId)) return null;
      const update: Record<string, unknown> = {};
      if (patch.planId !== undefined) {
        update['planId'] =
          patch.planId && Types.ObjectId.isValid(patch.planId)
            ? new Types.ObjectId(patch.planId)
            : null;
      }
      if (patch.planCode !== undefined) update['planCode'] = patch.planCode;
      if (patch.planName !== undefined) update['planName'] = patch.planName;
      if (patch.status !== undefined) update['status'] = patch.status;
      if (patch.billingCycle !== undefined) update['billingCycle'] = patch.billingCycle;
      if (patch.lockedPriceMinor !== undefined) update['lockedPriceMinor'] = patch.lockedPriceMinor;
      if (patch.maxShopsPerOwner !== undefined) update['maxShopsPerOwner'] = patch.maxShopsPerOwner;
      if (patch.maxStaffPerOwner !== undefined) update['maxStaffPerOwner'] = patch.maxStaffPerOwner;
      if (patch.trialEndsAt !== undefined) update['trialEndsAt'] = patch.trialEndsAt;
      if (patch.currentPeriodStart !== undefined)
        update['currentPeriodStart'] = patch.currentPeriodStart;
      if (patch.currentPeriodEnd !== undefined) update['currentPeriodEnd'] = patch.currentPeriodEnd;
      if (patch.actorUserId !== undefined) {
        update['updatedByUserId'] =
          patch.actorUserId && Types.ObjectId.isValid(patch.actorUserId)
            ? new Types.ObjectId(patch.actorUserId)
            : null;
      }
      const doc = await OwnerSubscriptionModel.findOneAndUpdate(
        { ownerUserId: new Types.ObjectId(ownerUserId) },
        { $set: update },
        { returnDocument: 'after' },
      ).lean<OwnerSubscriptionDocument | null>();
      return doc ? mapOwnerSubscriptionRecord(doc) : null;
    },
  };
}
