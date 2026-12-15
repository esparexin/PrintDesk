import { Types } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BillingInvoiceModel,
  BillingPaymentModel,
  OrderFileModel,
  OrderModel,
  OwnerSubscriptionModel,
  createMongoBillingInvoiceRepository,
  createMongoBillingPaymentRepository,
  createMongoOrderPersistence,
  createMongoOwnerSubscriptionRepository,
} from '@printdesk/server-core';
import { AuditLogModel, MembershipModel, ShopModel, UserModel } from '../models/index.js';
import { createMongoAdminRepository } from '../repositories/admin.repo.js';
import { createAdminPlanAndSubscriptionActions } from '../services/adminSubscriptionActions.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemorySubscriptionPersistence } from './inMemorySubscriptionRepo.js';

function createChain<T>(result: T) {
  const chain = {
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    lean: vi.fn(async () => result),
  };
  return chain;
}

describe('Phase 05 database-level admin and billing pagination', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('pushes admin listShops search, pagination, and count into MongoDB aggregation', async () => {
    const shopId = new Types.ObjectId();
    const ownerId = new Types.ObjectId();
    const aggSpy = vi.spyOn(ShopModel, 'aggregate').mockResolvedValueOnce([
      {
        items: [
          {
            _id: shopId,
            name: 'Sunrise Print',
            slug: 'sunrise-print',
            isActive: true,
            archivedAt: null,
            createdAt: new Date('2026-12-10T00:00:00.000Z'),
            owner: {
              _id: ownerId,
              email: 'owner@sunrise.test',
              name: 'Rao',
              isActive: true,
            },
          },
        ],
        meta: [{ total: 42 }],
      },
    ]);
    const memberAggSpy = vi
      .spyOn(MembershipModel, 'aggregate')
      .mockResolvedValueOnce([{ _id: shopId, count: 3 }]);

    const repo = createMongoAdminRepository();
    const res = await repo.listShops({ page: 2, limit: 10, search: 'sun+rise' });

    expect(aggSpy).toHaveBeenCalledTimes(1);
    const pipeline = aggSpy.mock.calls[0]?.[0] as Array<Record<string, unknown>>;
    expect(pipeline).toEqual(
      expect.arrayContaining([
        {
          $match: {
            $or: [
              { name: { $regex: 'sun\\+rise', $options: 'i' } },
              { slug: { $regex: 'sun\\+rise', $options: 'i' } },
              { 'owner.email': { $regex: 'sun\\+rise', $options: 'i' } },
              { 'owner.name': { $regex: 'sun\\+rise', $options: 'i' } },
            ],
          },
        },
        {
          $facet: {
            items: [{ $skip: 10 }, { $limit: 10 }],
            meta: [{ $count: 'total' }],
          },
        },
      ]),
    );
    expect(memberAggSpy).toHaveBeenCalledTimes(1);
    expect(res.total).toBe(42);
    expect(res.items[0]).toMatchObject({
      shopName: 'Sunrise Print',
      ownerEmail: 'owner@sunrise.test',
      staffCount: 3,
    });
  });

  it('pushes admin listActivity search and paging into MongoDB without loading 500 rows', async () => {
    const actorId = new Types.ObjectId();
    const auditId = new Types.ObjectId();
    const findUsersChain = createChain([{ _id: actorId }]);
    const findAuditsChain = createChain([
      {
        _id: auditId,
        action: 'ADMIN_PLAN_PUBLISHED',
        targetType: 'SUBSCRIPTION_PLAN',
        targetId: 'plan_1',
        actorUserId: actorId,
        createdAt: new Date('2026-12-11T00:00:00.000Z'),
      },
    ]);
    const hydrateUsersChain = createChain([
      { _id: actorId, email: 'super@printdesk.test', name: 'Admin', isActive: true },
    ]);

    vi.spyOn(UserModel, 'find')
      .mockReturnValueOnce(findUsersChain as never)
      .mockReturnValueOnce(hydrateUsersChain as never);
    const countSpy = vi.spyOn(AuditLogModel, 'countDocuments').mockResolvedValueOnce(17);
    const auditFindSpy = vi
      .spyOn(AuditLogModel, 'find')
      .mockReturnValueOnce(findAuditsChain as never);

    const repo = createMongoAdminRepository();
    const res = await repo.listActivity({ page: 3, limit: 5, search: 'super@' });

    expect(countSpy).toHaveBeenCalledTimes(1);
    expect(auditFindSpy).toHaveBeenCalledTimes(1);
    expect(findAuditsChain.skip).toHaveBeenCalledWith(10);
    expect(findAuditsChain.limit).toHaveBeenCalledWith(5);
    expect(res.total).toBe(17);
    expect(res.items[0]?.actorEmail).toBe('super@printdesk.test');
  });

  it('pushes billing payment and invoice filters + pagination into MongoDB queries', async () => {
    const payChain = createChain([]);
    const payCountSpy = vi.spyOn(BillingPaymentModel, 'countDocuments').mockResolvedValueOnce(9);
    const payFindSpy = vi.spyOn(BillingPaymentModel, 'find').mockReturnValueOnce(payChain as never);

    const payRepo = createMongoBillingPaymentRepository();
    const payRes = await payRepo.listAll({
      page: 2,
      limit: 15,
      status: 'SUCCEEDED',
      search: 'INV-2026',
    });

    expect(payCountSpy).toHaveBeenCalledTimes(1);
    expect(payFindSpy.mock.calls[0]?.[0]).toMatchObject({
      $and: [{ status: 'SUCCEEDED' }, { $or: expect.any(Array) }],
    });
    expect(payChain.skip).toHaveBeenCalledWith(15);
    expect(payChain.limit).toHaveBeenCalledWith(15);
    expect(payRes.total).toBe(9);

    const invChain = createChain([]);
    const invCountSpy = vi.spyOn(BillingInvoiceModel, 'countDocuments').mockResolvedValueOnce(4);
    const invFindSpy = vi.spyOn(BillingInvoiceModel, 'find').mockReturnValueOnce(invChain as never);

    const invRepo = createMongoBillingInvoiceRepository();
    const invRes = await invRepo.listAll({ page: 1, limit: 20, search: 'print' });

    expect(invCountSpy).toHaveBeenCalledTimes(1);
    expect(invFindSpy.mock.calls[0]?.[0]).toMatchObject({ $or: expect.any(Array) });
    expect(invChain.skip).toHaveBeenCalledWith(0);
    expect(invChain.limit).toHaveBeenCalledWith(20);
    expect(invRes.total).toBe(4);
  });

  it('uses listPaged for owner subscriptions cleanly while preserving DTO parity', async () => {
    const subChain = createChain([]);
    const countSpy = vi.spyOn(OwnerSubscriptionModel, 'countDocuments').mockResolvedValueOnce(12);
    vi.spyOn(OwnerSubscriptionModel, 'find').mockReturnValueOnce(subChain as never);
    const aggSpy = vi
      .spyOn(OwnerSubscriptionModel, 'aggregate')
      .mockResolvedValueOnce([{ items: [], meta: [{ total: 3 }] }]);

    const subRepo = createMongoOwnerSubscriptionRepository();
    const unsearched = await subRepo.listPaged!({ page: 2, limit: 5, now: new Date() });
    expect(countSpy).toHaveBeenCalledTimes(1);
    expect(subChain.skip).toHaveBeenCalledWith(5);
    expect(unsearched.total).toBe(12);

    const searched = await subRepo.listPaged!({
      page: 1,
      limit: 10,
      search: 'EXPIRED',
      now: new Date(),
    });
    expect(aggSpy).toHaveBeenCalledTimes(1);
    expect(searched.total).toBe(3);

    const store = createInMemoryAuthStore();
    const subPersist = createInMemorySubscriptionPersistence(store.nextId, () => new Date());
    const listAllSpy = vi.spyOn(subPersist.subscriptions, 'listAll');
    const customPagedRepo = {
      ...subPersist.subscriptions,
      listPaged: vi.fn(async () => ({ items: [], total: 7 })),
    };
    const actions = createAdminPlanAndSubscriptionActions({
      adminRepos: {
        getPlatformCounts: async () => ({
          totalShops: 0,
          activeShops: 0,
          totalStaff: 0,
          owners: [],
        }),
      },
      planRepos: subPersist.plans,
      subscriptionRepos: customPagedRepo,
      authRepos: store.authRepos,
      now: () => new Date(),
    });
    const dtoPage = await actions.listSubscriptions({ page: '1', limit: '10', search: 'trial' });
    expect(customPagedRepo.listPaged).toHaveBeenCalledTimes(1);
    expect(listAllSpy).not.toHaveBeenCalled();
    expect(dtoPage.pagination.total).toBe(7);
  });

  it('includes shopId in OrderFile aggregates and declares admin Membership/AuditLog indexes', async () => {
    const [shopId, orderId, now] = [new Types.ObjectId(), new Types.ObjectId(), new Date()];
    const row = {
      _id: orderId,
      shopId,
      orderNumber: 'PD-1',
      customerName: 'A',
      status: 'RECEIVED',
      downloadAuthorized: false,
      downloadConsentUpdatedAt: null,
      retentionHours: 24,
      uploadCompletedAt: now,
      expiresAt: now,
      storageCleanupStatus: 'NONE',
      createdAt: now,
      updatedAt: now,
    };
    vi.spyOn(OrderModel, 'find').mockReturnValueOnce(createChain([row]) as never);
    vi.spyOn(OrderModel, 'countDocuments').mockResolvedValueOnce(1);
    const fileAggSpy = vi.spyOn(OrderFileModel, 'aggregate').mockResolvedValueOnce([]);
    await createMongoOrderPersistence().orders.listOrdersByShop(shopId.toString(), {
      page: 1,
      limit: 10,
    });
    expect(fileAggSpy.mock.calls[0]?.[0]?.[0]).toMatchObject({ $match: { shopId } });
    expect(MembershipModel.schema.indexes().some(([f]) => 'isActive' in f && 'role' in f)).toBe(
      true,
    );
    expect(AuditLogModel.schema.indexes().some(([f]) => 'createdAt' in f && '_id' in f)).toBe(true);
  });
});
