import { resolveActivityDateBound, type ShopActivityQuery } from '@printdesk/contracts';
import { OrderEventModel, OrderModel } from '@printdesk/server-core';
import { Types } from 'mongoose';
import { AuditLogModel, UserModel } from '../models/index.js';
import {
  buildShopActivityPage,
  DOWNLOAD_AUDIT_ACTIONS,
  ORDER_AUDIT_ACTIONS,
  parseActivityCursorDate,
  STAFF_AUDIT_ACTIONS,
} from './activityFormat.js';
import type { ShopActivityRepositories } from './interfaces.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildAuditCategoryFilter(category: ShopActivityQuery['category']): unknown {
  if (category === 'ORDERS') return { $in: ORDER_AUDIT_ACTIONS };
  if (category === 'DOWNLOADS') return { $in: DOWNLOAD_AUDIT_ACTIONS };
  if (category === 'STAFF') return { $in: STAFF_AUDIT_ACTIONS };
  if (category === 'SHOP') {
    return { $nin: [...ORDER_AUDIT_ACTIONS, ...DOWNLOAD_AUDIT_ACTIONS, ...STAFF_AUDIT_ACTIONS] };
  }
  return undefined;
}

function buildCreatedAtRange(query: ShopActivityQuery): Record<string, Date> | undefined {
  const fromDate = query.from ? resolveActivityDateBound(query.from, 'start') : undefined;
  const toDate = query.to ? resolveActivityDateBound(query.to, 'end') : undefined;
  const cursorDate = parseActivityCursorDate(query.cursor);
  let upper = toDate;
  if (cursorDate && (!upper || cursorDate < upper)) upper = cursorDate;
  if (!fromDate && !upper) return undefined;
  return { ...(fromDate ? { $gte: fromDate } : {}), ...(upper ? { $lte: upper } : {}) };
}

/** Creates MongoDB repository queries for unified filtered shop activity history. */
export function createMongoShopActivityRepository(): ShopActivityRepositories {
  return {
    async listShopActivity(shopId, query) {
      if (!Types.ObjectId.isValid(shopId)) return { items: [], nextCursor: null };
      const shopObjId = new Types.ObjectId(shopId);
      const dateRange = buildCreatedAtRange(query);

      let orderIdFilter: { $in: Types.ObjectId[] } | undefined;
      if (query.orderNumber) {
        const matchedOrders = await OrderModel.find({
          shopId: shopObjId,
          orderNumber: new RegExp(escapeRegex(query.orderNumber), 'i'),
        })
          .select({ _id: 1 })
          .limit(250)
          .lean();
        if (matchedOrders.length === 0) return { items: [], nextCursor: null };
        orderIdFilter = { $in: matchedOrders.map((o) => o._id as Types.ObjectId) };
      }

      let actorFilter: Types.ObjectId | { $in: Array<Types.ObjectId | null> } | null | undefined;
      if (query.performedBy) {
        const term = query.performedBy.toLowerCase();
        const matchesSystem = 'system customer'.includes(term);
        const users = await UserModel.find({
          email: new RegExp(escapeRegex(query.performedBy), 'i'),
        })
          .select({ _id: 1 })
          .limit(100)
          .lean();
        const userIds: Array<Types.ObjectId | null> = users.map((u) => u._id as Types.ObjectId);
        if (matchesSystem) userIds.push(null);
        if (userIds.length === 0) return { items: [], nextCursor: null };
        actorFilter = { $in: userIds };
      }

      const fetchCap = query.q ? Math.max(200, query.limit + 25) : query.limit + 20;
      const includeOrderEvents = query.category === 'ALL' || query.category === 'ORDERS';
      const actionFilter = buildAuditCategoryFilter(query.category);

      const auditCriteria: Record<string, unknown> = { shopId: shopObjId };
      if (dateRange) auditCriteria.createdAt = dateRange;
      if (actionFilter) auditCriteria.action = actionFilter;
      if (orderIdFilter) auditCriteria.orderId = orderIdFilter;
      if (actorFilter !== undefined) auditCriteria.actorUserId = actorFilter;

      const orderCriteria: Record<string, unknown> = { shopId: shopObjId };
      if (dateRange) orderCriteria.createdAt = dateRange;
      if (orderIdFilter) orderCriteria.orderId = orderIdFilter;
      if (actorFilter !== undefined) orderCriteria.actorUserId = actorFilter;

      const [audits, orderEvents] = await Promise.all([
        AuditLogModel.find(auditCriteria).sort({ createdAt: -1, _id: -1 }).limit(fetchCap).lean(),
        includeOrderEvents
          ? OrderEventModel.find(orderCriteria)
              .sort({ createdAt: -1, _id: -1 })
              .limit(fetchCap)
              .lean()
          : Promise.resolve([]),
      ]);

      const userIds = Array.from(
        new Set(
          [...audits.map((a) => a.actorUserId), ...orderEvents.map((e) => e.actorUserId)]
            .filter((v): v is Types.ObjectId => Boolean(v))
            .map((v) => v.toString()),
        ),
      );
      const orderIds = Array.from(
        new Set(
          [...audits.map((a) => a.orderId), ...orderEvents.map((e) => e.orderId)]
            .filter((v): v is Types.ObjectId => Boolean(v))
            .map((v) => v.toString()),
        ),
      );

      const [users, orders] = await Promise.all([
        userIds.length > 0
          ? UserModel.find({ _id: { $in: userIds.map((id) => new Types.ObjectId(id)) } })
              .select({ email: 1 })
              .lean()
          : Promise.resolve([]),
        orderIds.length > 0
          ? OrderModel.find({ _id: { $in: orderIds.map((id) => new Types.ObjectId(id)) } })
              .select({ orderNumber: 1 })
              .lean()
          : Promise.resolve([]),
      ]);

      const emailById = new Map(users.map((u) => [u._id.toString(), u.email]));
      const orderNumById = new Map(orders.map((o) => [o._id.toString(), o.orderNumber]));

      return buildShopActivityPage({
        audits: audits.map((a) => ({
          id: a._id.toString(),
          action: a.action,
          actorEmail: a.actorUserId ? (emailById.get(a.actorUserId.toString()) ?? null) : null,
          targetType: a.targetType,
          targetId: a.targetId ?? null,
          orderNumber: a.orderId ? (orderNumById.get(a.orderId.toString()) ?? null) : null,
          createdAt: a.createdAt,
        })),
        orderEvents: orderEvents.map((e) => ({
          id: e._id.toString(),
          orderId: e.orderId.toString(),
          orderNumber: orderNumById.get(e.orderId.toString()) ?? null,
          actorType: e.actorType,
          actorEmail: e.actorUserId ? (emailById.get(e.actorUserId.toString()) ?? null) : null,
          fromStatus: e.fromStatus ?? null,
          toStatus: e.toStatus,
          createdAt: e.createdAt,
        })),
        query,
      });
    },
  };
}
