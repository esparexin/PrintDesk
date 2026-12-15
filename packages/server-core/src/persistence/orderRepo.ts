import { createPaginationMeta, formatShopOrderNumber } from '@printdesk/contracts';
import { Types } from 'mongoose';
import { createConflictError } from '../errors.js';
import {
  OrderEventModel,
  OrderFileModel,
  OrderModel,
  ShopCounterModel,
  type OrderDocument,
  type OrderFileDocument,
} from './models/index.js';
import { isMongoDuplicateKey } from './models/sharedModel.js';
import type { OrderRepository } from './orderInterfaces.js';
import {
  escapeSearchRegex,
  mapOrderFile,
  mapOrderRecord,
  mapPublicOrderFile,
} from './orderMappers.js';
import { mongoOrderEventAndScanMethods } from './orderScanRepo.js';

async function loadScopedOrderFiles(
  orderId: Types.ObjectId,
  shopId: Types.ObjectId,
): Promise<OrderFileDocument[]> {
  return OrderFileModel.find({ orderId, shopId })
    .sort({ createdAt: 1, _id: 1 })
    .lean<OrderFileDocument[]>();
}

async function findWithFilesByFilter(filter: Record<string, unknown>) {
  const order = await OrderModel.findOne(filter).lean<OrderDocument | null>();
  if (!order) return null;
  const files = await loadScopedOrderFiles(order._id, order.shopId);
  return { order: mapOrderRecord(order), files: files.map(mapOrderFile) };
}

export function createMongoOrderRepository(): OrderRepository {
  return {
    async allocateOrderNumber(shopId) {
      const shopObjectId = new Types.ObjectId(shopId);
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const counter = await ShopCounterModel.findOneAndUpdate(
            { shopId: shopObjectId },
            { $inc: { seq: 1 } },
            { upsert: true, returnDocument: 'after' },
          ).lean();
          if (counter) {
            return formatShopOrderNumber(counter.seq);
          }
        } catch (error) {
          if (isMongoDuplicateKey(error) && attempt === 0) continue;
          throw error;
        }
      }
      throw new Error('Failed to allocate shop order number');
    },

    async createOrderWithFiles(input) {
      const shopObjectId = new Types.ObjectId(input.shopId);
      let order: OrderDocument;
      try {
        order = await OrderModel.create({
          shopId: shopObjectId,
          uploadSessionId: input.uploadSessionId ? new Types.ObjectId(input.uploadSessionId) : null,
          orderNumber: input.orderNumber,
          customerName: input.customerName,
          printInstructions: input.printInstructions,
          trackingTokenHash: input.trackingTokenHash,
          status: 'RECEIVED',
          downloadAuthorized: Boolean(input.downloadAuthorized),
          downloadConsentUpdatedAt: input.downloadAuthorized ? input.uploadCompletedAt : null,
          retentionHours: input.retentionHours,
          uploadCompletedAt: input.uploadCompletedAt,
          expiresAt: input.expiresAt,
          storageCleanupStatus: 'NONE',
        });
      } catch (error) {
        if (isMongoDuplicateKey(error)) {
          throw createConflictError('Order number or tracking identifier conflict');
        }
        throw error;
      }

      try {
        const fileDocs = await OrderFileModel.insertMany(
          input.files.map((file) => ({
            assetId: file.assetId,
            shopId: shopObjectId,
            orderId: order._id,
            uploadId: file.uploadId,
            originalFilename: file.originalFilename,
            extension: file.extension,
            mimeType: file.mimeType,
            sizeBytes: file.sizeBytes,
            stage: null,
            storageKey: null,
            stagingKey: file.stagingKey,
            eTag: file.eTag,
            versionId: file.versionId,
            scanStatus: 'PENDING_SCAN' as const,
            failureReason: null,
          })),
        );

        await OrderEventModel.create({
          shopId: shopObjectId,
          orderId: order._id,
          actorType: 'CUSTOMER',
          actorUserId: null,
          fromStatus: null,
          toStatus: 'RECEIVED',
        });

        return { order: mapOrderRecord(order), files: fileDocs.map(mapOrderFile) };
      } catch (error) {
        await OrderFileModel.deleteMany({ orderId: order._id }).catch(() => undefined);
        await OrderModel.deleteOne({ _id: order._id }).catch(() => undefined);
        throw error;
      }
    },

    async findOrderByTrackingTokenHash(trackingTokenHash) {
      const order = await OrderModel.findOne({ trackingTokenHash }).lean<OrderDocument | null>();
      if (!order) return null;
      const files = await loadScopedOrderFiles(order._id, order.shopId);
      return {
        shopId: order.shopId.toString(),
        orderNumber: order.orderNumber,
        status: order.status,
        downloadAuthorized: Boolean(order.downloadAuthorized),
        downloadConsentUpdatedAt: order.downloadConsentUpdatedAt ?? null,
        filesCount: files.length,
        files: files.map(mapPublicOrderFile),
        submittedAt: order.uploadCompletedAt,
        expiresAt: order.expiresAt,
      };
    },

    async findOrderByUploadSessionId(shopId, uploadSessionId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(uploadSessionId)) return null;
      return findWithFilesByFilter({
        shopId: new Types.ObjectId(shopId),
        uploadSessionId: new Types.ObjectId(uploadSessionId),
      });
    },

    async findOrderByIdScoped(shopId, orderId) {
      if (!Types.ObjectId.isValid(shopId) || !Types.ObjectId.isValid(orderId)) return null;
      return findWithFilesByFilter({
        _id: new Types.ObjectId(orderId),
        shopId: new Types.ObjectId(shopId),
      });
    },

    async findOrderFileScoped(shopId, orderId, fileId) {
      if (
        !Types.ObjectId.isValid(shopId) ||
        !Types.ObjectId.isValid(orderId) ||
        !Types.ObjectId.isValid(fileId)
      ) {
        return null;
      }
      const doc = await OrderFileModel.findOne({
        _id: new Types.ObjectId(fileId),
        orderId: new Types.ObjectId(orderId),
        shopId: new Types.ObjectId(shopId),
      }).lean<OrderFileDocument | null>();
      return doc ? mapOrderFile(doc) : null;
    },

    async listOrdersByShop(shopId, query) {
      if (!Types.ObjectId.isValid(shopId)) {
        return {
          items: [],
          pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0 },
        };
      }
      const shopObjectId = new Types.ObjectId(shopId);
      const filter: Record<string, unknown> = { shopId: shopObjectId };
      if (query.status) filter['status'] = query.status;
      if (query.expired === 'only' || query.expired === 'exclude') {
        const now = query.now ?? new Date();
        filter['expiresAt'] = query.expired === 'only' ? { $lte: now } : { $gt: now };
      }
      if (query.q && query.q.trim().length > 0) {
        const pattern = new RegExp(escapeSearchRegex(query.q.trim()), 'i');
        filter['$or'] = [{ orderNumber: pattern }, { customerName: pattern }];
      }

      const skip = (query.page - 1) * query.limit;
      const [docs, total] = await Promise.all([
        OrderModel.find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(query.limit)
          .lean<OrderDocument[]>(),
        OrderModel.countDocuments(filter),
      ]);

      const orderIds = docs.map((d) => d._id);
      const countRows =
        orderIds.length > 0
          ? await OrderFileModel.aggregate<{ _id: Types.ObjectId; count: number }>([
              { $match: { shopId: shopObjectId, orderId: { $in: orderIds } } },
              { $group: { _id: '$orderId', count: { $sum: 1 } } },
            ])
          : [];
      const counts = new Map(countRows.map((row) => [row._id.toString(), row.count]));

      return {
        items: docs.map((doc) => ({
          ...mapOrderRecord(doc),
          filesCount: counts.get(doc._id.toString()) ?? 0,
        })),
        pagination: createPaginationMeta(query.page, query.limit, total),
      };
    },

    async countUnexpiredActiveOrdersByShop(shopId, now) {
      if (!Types.ObjectId.isValid(shopId)) return 0;
      return OrderModel.countDocuments({
        shopId: new Types.ObjectId(shopId),
        expiresAt: { $gt: now },
        status: { $ne: 'COLLECTED' },
      });
    },

    async listOrdersNeedingCleanupByShop(shopId) {
      if (!Types.ObjectId.isValid(shopId)) return [];
      const docs = await OrderModel.find({
        shopId: new Types.ObjectId(shopId),
        storageCleanupStatus: { $ne: 'VERIFIED' },
      })
        .select({ _id: 1 })
        .lean<Array<Pick<OrderDocument, '_id'>>>();
      return docs.map((d) => ({ id: d._id.toString() }));
    },

    ...mongoOrderEventAndScanMethods,
  };
}
