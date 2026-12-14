import { DeleteShopSchema, type DeleteShopResponse } from '@printdesk/contracts';
import {
  buildOrderRootPrefix,
  createConflictError,
  createNotFoundError,
  createValidationError,
  parseWithSchema,
  type MongoOrderPersistence,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import type { ShopRepositories } from '../repositories/interfaces.js';
import { requireShopCapability } from './shopAuthz.js';
import type { ShopAuditFn } from './shopProfile.js';

/** Safely logical-deletes an owner's shop after verifying confirmation, zero active orders, and cleanup. */
export async function executeDeleteShop(input: {
  shopRepos: ShopRepositories;
  orderPersistence?: Pick<MongoOrderPersistence, 'orders' | 'cleanup'> | undefined;
  storage?: OrderStorageAdapter | null | undefined;
  audit: ShopAuditFn;
  onAfterDelete?: ((shopId: string, now: Date) => Promise<void>) | undefined;
  shopId: string;
  actorUserId: string;
  rawInput: unknown;
  now: Date;
}): Promise<DeleteShopResponse> {
  await requireShopCapability(input.shopRepos, input.shopId, input.actorUserId, 'canDeleteShop');
  const parsed = parseWithSchema(DeleteShopSchema, input.rawInput);
  const shop = await input.shopRepos.findShopById(input.shopId);
  if (!shop) throw createNotFoundError('Shop not found');

  const typed = parsed.confirmText.trim();
  const matches = typed.toLowerCase() === shop.slug.toLowerCase() || typed === shop.name.trim();
  if (!matches) {
    throw createValidationError('Type the exact shop slug or shop name to confirm deletion');
  }

  if (input.orderPersistence?.orders) {
    const activeOrders = await input.orderPersistence.orders.countUnexpiredActiveOrdersByShop(
      input.shopId,
      input.now,
    );
    if (activeOrders > 0) {
      throw createConflictError(
        'Complete or collect all active unexpired print requests before deleting this shop',
      );
    }

    const prefix = input.storage?.rootPrefix;
    if (prefix) {
      const toClean = await input.orderPersistence.orders.listOrdersNeedingCleanupByShop(
        input.shopId,
      );
      await Promise.all(
        toClean.map((order) =>
          input.orderPersistence!.cleanup.enqueueCleanupJobIdempotent({
            shopId: input.shopId,
            orderId: order.id,
            orderPrefix: buildOrderRootPrefix(prefix, input.shopId, order.id),
            runAt: input.now,
          }),
        ),
      );
    }
  }

  await input.storage?.deleteBrandingPrefix(input.shopId).catch(() => undefined);

  const deleted = await input.shopRepos.softDeleteShopAtomic(input.shopId, input.now);
  if (!deleted) throw createNotFoundError('Shop not found');

  if (input.onAfterDelete) await input.onAfterDelete(input.shopId, input.now);
  await input.audit(input.shopId, input.actorUserId, 'SHOP_DELETED', 'SHOP', input.shopId);
  return { deleted: true, shopId: input.shopId };
}
