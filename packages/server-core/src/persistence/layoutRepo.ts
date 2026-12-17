import { Types } from 'mongoose';
import { createConflictError } from '../errors.js';
import type { SavedLayoutRecord, SavedLayoutRepository } from './layoutInterfaces.js';
import { SavedLayoutModel, type SavedLayoutDocument } from './models/index.js';
import { isMongoDuplicateKey, normalizeOptionalFields } from './models/sharedModel.js';

export const LAYOUT_PLACEMENT_OPTIONAL_KEYS = [
  'background',
  'imageFit',
  'resizeAspectLocked',
] as const;

export function sanitizeLayoutItems(items: SavedLayoutRecord['items']): SavedLayoutRecord['items'] {
  return items.map((item) => normalizeOptionalFields(item, LAYOUT_PLACEMENT_OPTIONAL_KEYS));
}

function mapSavedLayoutRecord(doc: SavedLayoutDocument): SavedLayoutRecord {
  return {
    id: doc._id.toString(),
    shopId: doc.shopId.toString(),
    orderId: doc.orderId.toString(),
    name: doc.name,
    printStatus: doc.printStatus,
    canvas: doc.canvas,
    items: sanitizeLayoutItems(doc.items),
    createdByUserId: doc.createdByUserId.toString(),
    updatedByUserId: doc.updatedByUserId.toString(),
    lastPrintedAt: doc.lastPrintedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toScopedLayoutFilter(
  shopId: string,
  orderId: string,
  layoutId: string,
): Record<string, Types.ObjectId> | null {
  if (
    !Types.ObjectId.isValid(shopId) ||
    !Types.ObjectId.isValid(orderId) ||
    !Types.ObjectId.isValid(layoutId)
  ) {
    return null;
  }
  return {
    _id: new Types.ObjectId(layoutId),
    shopId: new Types.ObjectId(shopId),
    orderId: new Types.ObjectId(orderId),
  };
}

async function patchLayoutDoc(
  filter: Record<string, Types.ObjectId>,
  patch: Record<string, unknown>,
): Promise<SavedLayoutRecord | null> {
  try {
    const doc = await SavedLayoutModel.findOneAndUpdate(
      filter,
      { $set: patch },
      { returnDocument: 'after' },
    ).lean<SavedLayoutDocument | null>();
    return doc ? mapSavedLayoutRecord(doc) : null;
  } catch (error) {
    if (isMongoDuplicateKey(error)) {
      throw createConflictError('A layout with this name already exists for this order');
    }
    throw error;
  }
}

export function createMongoSavedLayoutRepository(): SavedLayoutRepository {
  return {
    async listByOrderScoped(shopId, orderId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(orderId)) return [];
      const docs = await SavedLayoutModel.find({
        shopId: new Types.ObjectId(shopId),
        orderId: new Types.ObjectId(orderId),
      })
        .sort({ updatedAt: -1, _id: -1 })
        .lean<SavedLayoutDocument[]>();
      return docs.map(mapSavedLayoutRecord);
    },

    async countByOrderScoped(shopId, orderId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(orderId)) return 0;
      return SavedLayoutModel.countDocuments({
        shopId: new Types.ObjectId(shopId),
        orderId: new Types.ObjectId(orderId),
      });
    },

    async findByIdScoped(shopId, orderId, layoutId) {
      const filter = toScopedLayoutFilter(shopId, orderId, layoutId);
      if (!filter) return null;
      const doc = await SavedLayoutModel.findOne(filter).lean<SavedLayoutDocument | null>();
      return doc ? mapSavedLayoutRecord(doc) : null;
    },

    async create(input) {
      const actorId = new Types.ObjectId(input.actorUserId);
      try {
        const doc = await SavedLayoutModel.create({
          shopId: new Types.ObjectId(input.shopId),
          orderId: new Types.ObjectId(input.orderId),
          name: input.name,
          printStatus: 'PENDING_PRINT',
          canvas: input.canvas,
          items: sanitizeLayoutItems(input.items),
          createdByUserId: actorId,
          updatedByUserId: actorId,
          lastPrintedAt: null,
        });
        return mapSavedLayoutRecord(doc.toObject());
      } catch (error) {
        if (isMongoDuplicateKey(error)) {
          throw createConflictError('A layout with this name already exists for this order');
        }
        throw error;
      }
    },

    async updateScoped(shopId, orderId, layoutId, input) {
      const filter = toScopedLayoutFilter(shopId, orderId, layoutId);
      if (!filter) return null;
      return patchLayoutDoc(filter, {
        canvas: input.canvas,
        items: sanitizeLayoutItems(input.items),
        updatedByUserId: new Types.ObjectId(input.actorUserId),
        ...(input.name !== undefined ? { name: input.name } : {}),
      });
    },

    async updatePrintStatusScoped(shopId, orderId, layoutId, printStatus, actorUserId, now) {
      const filter = toScopedLayoutFilter(shopId, orderId, layoutId);
      if (!filter) return null;
      return patchLayoutDoc(filter, {
        printStatus,
        updatedByUserId: new Types.ObjectId(actorUserId),
        ...(printStatus === 'PRINTED' ? { lastPrintedAt: now } : {}),
      });
    },

    async deleteScoped(shopId, orderId, layoutId) {
      const filter = toScopedLayoutFilter(shopId, orderId, layoutId);
      if (!filter) return false;
      const result = await SavedLayoutModel.deleteOne(filter);
      return result.deletedCount === 1;
    },

    async deleteByOrderScoped(shopId, orderId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(orderId)) return 0;
      const result = await SavedLayoutModel.deleteMany({
        shopId: new Types.ObjectId(shopId),
        orderId: new Types.ObjectId(orderId),
      });
      return result.deletedCount ?? 0;
    },
  };
}
