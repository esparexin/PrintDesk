import { OrderEventModel, OrderModel, type OrderDocument } from '@printdesk/server-core';
import { Types } from 'mongoose';
import {
  AuditLogModel,
  UserModel,
  type AuditLogDocument,
  type UserDocument,
} from '../models/index.js';
import { buildShopActivityPage, parseActivityCursorDate } from './activityFormat.js';
import type { ShopActivityRepositories } from './interfaces.js';

/**
 * Queries shop audit logs and order events for owner activity history timelines.
 */
export function createMongoShopActivityRepository(): ShopActivityRepositories {
  return {
    async listShopActivity(shopId, options) {
      if (!Types.ObjectId.isValid(shopId)) {
        return { items: [], nextCursor: null };
      }
      const shopObjId = new Types.ObjectId(shopId);
      const cursorDate = parseActivityCursorDate(options.cursor);
      const timeFilter = cursorDate ? { createdAt: { $lte: cursorDate } } : {};
      const fetchLimit = options.limit + 15;

      const [audits, events] = await Promise.all([
        AuditLogModel.find({ shopId: shopObjId, ...timeFilter })
          .sort({ createdAt: -1 })
          .limit(fetchLimit)
          .lean<AuditLogDocument[]>(),
        OrderEventModel.find({ shopId: shopObjId, ...timeFilter })
          .sort({ createdAt: -1 })
          .limit(fetchLimit)
          .lean(),
      ]);

      const userIds = new Set<string>();
      for (const a of audits) {
        if (a.actorUserId) userIds.add(a.actorUserId.toString());
      }
      for (const e of events) {
        if (e.actorUserId) userIds.add(e.actorUserId.toString());
      }
      const orderIds = [...new Set(events.map((e) => e.orderId.toString()))];

      const [users, orders] = await Promise.all([
        userIds.size > 0
          ? UserModel.find({ _id: { $in: [...userIds].map((id) => new Types.ObjectId(id)) } })
              .select('email')
              .lean<Array<Pick<UserDocument, '_id' | 'email'>>>()
          : Promise.resolve([]),
        orderIds.length > 0
          ? OrderModel.find({ _id: { $in: orderIds.map((id) => new Types.ObjectId(id)) } })
              .select('orderNumber')
              .lean<Array<Pick<OrderDocument, '_id' | 'orderNumber'>>>()
          : Promise.resolve([]),
      ]);

      const emailById = new Map(users.map((u) => [u._id.toString(), u.email]));
      const orderNoById = new Map(orders.map((o) => [o._id.toString(), o.orderNumber]));

      return buildShopActivityPage({
        audits: audits.map((a) => ({
          id: a._id.toString(),
          action: a.action,
          actorEmail: a.actorUserId ? (emailById.get(a.actorUserId.toString()) ?? null) : null,
          targetType: a.targetType,
          targetId: a.targetId,
          createdAt: a.createdAt,
        })),
        orderEvents: events.map((e) => ({
          id: e._id.toString(),
          orderId: e.orderId.toString(),
          orderNumber: orderNoById.get(e.orderId.toString()) ?? null,
          actorType: e.actorType,
          actorEmail: e.actorUserId ? (emailById.get(e.actorUserId.toString()) ?? null) : null,
          fromStatus: e.fromStatus,
          toStatus: e.toStatus,
          createdAt: e.createdAt,
        })),
        limit: options.limit,
        ...(options.cursor ? { cursor: options.cursor } : {}),
      });
    },
  };
}
