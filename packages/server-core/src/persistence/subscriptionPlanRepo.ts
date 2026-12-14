import type { PlanStatus } from '@printdesk/contracts';
import { Types } from 'mongoose';
import { createConflictError } from '../errors.js';
import { SubscriptionPlanModel, type SubscriptionPlanDocument } from './models/index.js';
import { isMongoDuplicateKey } from './models/sharedModel.js';
import type {
  SubscriptionPlanRecord,
  SubscriptionPlanRepository,
} from './subscriptionInterfaces.js';

function mapPlanRecord(doc: SubscriptionPlanDocument): SubscriptionPlanRecord {
  return {
    id: doc._id.toString(),
    code: doc.code,
    name: doc.name,
    description: doc.description,
    status: doc.status,
    currency: doc.currency,
    monthlyPriceMinor: doc.monthlyPriceMinor,
    yearlyPriceMinor: doc.yearlyPriceMinor,
    maxShopsPerOwner: doc.maxShopsPerOwner,
    maxStaffPerOwner: doc.maxStaffPerOwner,
    publishedAt: doc.publishedAt,
    archivedAt: doc.archivedAt,
    createdByUserId: doc.createdByUserId.toString(),
    updatedByUserId: doc.updatedByUserId.toString(),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function patchPlanDoc(
  planId: string,
  actorUserId: string,
  patch: Record<string, unknown>,
): Promise<SubscriptionPlanRecord | null> {
  if (!Types.ObjectId.isValid(planId)) return null;
  const doc = await SubscriptionPlanModel.findByIdAndUpdate(
    planId,
    { $set: { ...patch, updatedByUserId: new Types.ObjectId(actorUserId) } },
    { returnDocument: 'after' },
  ).lean<SubscriptionPlanDocument | null>();
  return doc ? mapPlanRecord(doc) : null;
}

export function createMongoSubscriptionPlanRepository(): SubscriptionPlanRepository {
  return {
    async listAll() {
      const docs = await SubscriptionPlanModel.find({})
        .sort({ createdAt: -1, _id: -1 })
        .lean<SubscriptionPlanDocument[]>();
      return docs.map(mapPlanRecord);
    },

    async listPublished() {
      const docs = await SubscriptionPlanModel.find({ status: 'PUBLISHED' })
        .sort({ monthlyPriceMinor: 1, _id: 1 })
        .lean<SubscriptionPlanDocument[]>();
      return docs.map(mapPlanRecord);
    },

    async findById(planId) {
      if (!Types.ObjectId.isValid(planId)) return null;
      const doc = await SubscriptionPlanModel.findById(
        planId,
      ).lean<SubscriptionPlanDocument | null>();
      return doc ? mapPlanRecord(doc) : null;
    },

    async create(input) {
      const actorId = new Types.ObjectId(input.actorUserId);
      try {
        const doc = await SubscriptionPlanModel.create({
          code: input.code,
          name: input.name,
          description: input.description,
          status: 'DRAFT',
          monthlyPriceMinor: input.monthlyPriceMinor,
          yearlyPriceMinor: input.yearlyPriceMinor,
          maxShopsPerOwner: input.maxShopsPerOwner,
          maxStaffPerOwner: input.maxStaffPerOwner,
          publishedAt: null,
          archivedAt: null,
          createdByUserId: actorId,
          updatedByUserId: actorId,
        });
        return mapPlanRecord(doc.toObject());
      } catch (error) {
        if (isMongoDuplicateKey(error)) {
          throw createConflictError('A subscription plan with this code already exists');
        }
        throw error;
      }
    },

    async update(planId, input) {
      const patch: Record<string, unknown> = {};
      if (input.name !== undefined) patch['name'] = input.name;
      if (input.description !== undefined) patch['description'] = input.description;
      if (input.monthlyPriceMinor !== undefined)
        patch['monthlyPriceMinor'] = input.monthlyPriceMinor;
      if (input.yearlyPriceMinor !== undefined) patch['yearlyPriceMinor'] = input.yearlyPriceMinor;
      if (input.maxShopsPerOwner !== undefined) patch['maxShopsPerOwner'] = input.maxShopsPerOwner;
      if (input.maxStaffPerOwner !== undefined) patch['maxStaffPerOwner'] = input.maxStaffPerOwner;
      return patchPlanDoc(planId, input.actorUserId, patch);
    },

    async updateStatus(planId, status: PlanStatus, actorUserId, now) {
      const patch: Record<string, unknown> = { status };
      if (status === 'PUBLISHED') {
        patch['publishedAt'] = now;
        patch['archivedAt'] = null;
      } else if (status === 'ARCHIVED') {
        patch['archivedAt'] = now;
      }
      return patchPlanDoc(planId, actorUserId, patch);
    },
  };
}
