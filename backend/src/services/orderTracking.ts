import {
  UpdateOrderDownloadConsentSchema,
  type OperatorOrderSseEvent,
  type PublicOrderTrackingDto,
} from '@printdesk/contracts';
import {
  buildOrderRootPrefix,
  createConflictError,
  createNotFoundError,
  hashOpaqueToken,
  parseWithSchema,
  type MongoOrderPersistence,
  type OrderStorageAdapter,
  type PublicTrackedOrderRecord,
} from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';
import { toOperatorOrderSummaryDto } from './operatorOrder.service.js';

export function toPublicOrderTrackingDto(
  shopName: string,
  shopSlug: string,
  tracked: PublicTrackedOrderRecord,
): PublicOrderTrackingDto {
  return {
    shopName,
    shopSlug,
    orderNumber: tracked.orderNumber,
    status: tracked.status,
    downloadAuthorized: tracked.downloadAuthorized,
    downloadConsentUpdatedAt: tracked.downloadConsentUpdatedAt
      ? tracked.downloadConsentUpdatedAt.toISOString()
      : null,
    filesCount: tracked.filesCount,
    files: tracked.files,
    submittedAt: tracked.submittedAt.toISOString(),
    expiresAt: tracked.expiresAt.toISOString(),
  };
}

/** Records customer download consent grants and revocations without exposing credentials or URLs. */
export async function recordOrderDownloadConsentAudit(
  authRepos: Pick<AuthRepositories, 'recordAudit'> | undefined,
  shopId: string,
  orderId: string,
  granted: boolean,
): Promise<void> {
  if (!authRepos) return;
  await authRepos.recordAudit({
    shopId,
    actorUserId: null,
    actorRole: 'CUSTOMER',
    orderId,
    action: granted ? 'ORDER_DOWNLOAD_CONSENT_GRANTED' : 'ORDER_DOWNLOAD_CONSENT_REVOKED',
    targetType: 'ORDER',
    targetId: orderId,
  });
}

async function resolveTrackedOrderAndShop(
  rawToken: string,
  orders: MongoOrderPersistence['orders'],
  shopRepos: Pick<ShopRepositories, 'findShopById'>,
) {
  const token = rawToken.trim();
  if (token.length < 32) throw createNotFoundError('Order tracking link not found');
  const tokenHash = hashOpaqueToken(token);
  const tracked = await orders.findOrderByTrackingTokenHash(tokenHash);
  if (!tracked) throw createNotFoundError('Order tracking link not found');
  const shop = await shopRepos.findShopById(tracked.shopId);
  if (!shop || !shop.isActive) throw createNotFoundError('Order tracking link not found');
  return { tokenHash, tracked, shop };
}

/** Loads private customer order tracking DTO after active shop verification. */
export async function executeTrackCustomerOrder(
  rawToken: string,
  orders: MongoOrderPersistence['orders'],
  shopRepos: Pick<ShopRepositories, 'findShopById'>,
): Promise<PublicOrderTrackingDto> {
  const { tracked, shop } = await resolveTrackedOrderAndShop(rawToken, orders, shopRepos);
  return toPublicOrderTrackingDto(shop.name, shop.slug, tracked);
}

export interface TrackedOrderMutationDeps {
  rawToken: string;
  orders: MongoOrderPersistence['orders'];
  shopRepos: Pick<ShopRepositories, 'findShopById'>;
  authRepos?: Pick<AuthRepositories, 'recordAudit'>;
  onOrderEvent?: (event: OperatorOrderSseEvent) => void;
  now: Date;
}

async function resolveUnexpiredTrackedOrder(
  deps: TrackedOrderMutationDeps,
  expiredMessage: string,
) {
  const resolved = await resolveTrackedOrderAndShop(deps.rawToken, deps.orders, deps.shopRepos);
  if (deps.now >= resolved.tracked.expiresAt) {
    throw createConflictError(expiredMessage);
  }
  return resolved;
}

/** Applies a customer-authorized consent change from the tracking endpoint and publishes SSE updates. */
export async function executeCustomerDownloadConsentUpdate(
  deps: TrackedOrderMutationDeps & { rawInput: unknown },
): Promise<PublicOrderTrackingDto> {
  const parsed = parseWithSchema(UpdateOrderDownloadConsentSchema, deps.rawInput);
  const expiredMsg = 'Order files have expired and download permission can no longer be changed';
  const { tokenHash, tracked, shop } = await resolveUnexpiredTrackedOrder(deps, expiredMsg);
  const updated = await deps.orders.updateOrderDownloadConsentByTrackingTokenHash(
    tokenHash,
    parsed.downloadAuthorized,
    deps.now,
  );
  if (!updated) throw createConflictError(expiredMsg);
  await recordOrderDownloadConsentAudit(
    deps.authRepos,
    shop.id,
    updated.id,
    parsed.downloadAuthorized,
  );
  deps.onOrderEvent?.({
    type: 'order.updated',
    shopId: shop.id,
    order: toOperatorOrderSummaryDto(updated, tracked.filesCount),
  });
  return toPublicOrderTrackingDto(shop.name, shop.slug, {
    ...tracked,
    downloadAuthorized: updated.downloadAuthorized,
    downloadConsentUpdatedAt: updated.downloadConsentUpdatedAt,
  });
}

/** Immediately expires an active order, disables download consent, and purges stored files. */
export async function executeCustomerOrderFilePurge(
  deps: TrackedOrderMutationDeps & {
    cleanup: MongoOrderPersistence['cleanup'];
    layouts?: MongoOrderPersistence['layouts'] | undefined;
    storage: OrderStorageAdapter | null;
  },
): Promise<PublicOrderTrackingDto> {
  const expiredMsg = 'Order files have already expired or been deleted';
  const { tokenHash, tracked, shop } = await resolveUnexpiredTrackedOrder(deps, expiredMsg);
  const updated = await deps.orders.expireOrderNowByTrackingTokenHash(tokenHash, deps.now);
  if (!updated) throw createConflictError(expiredMsg);

  await deps.authRepos?.recordAudit({
    shopId: shop.id,
    actorUserId: null,
    actorRole: 'CUSTOMER',
    orderId: updated.id,
    action: 'ORDER_FILES_DELETED_BY_CUSTOMER',
    targetType: 'ORDER',
    targetId: updated.id,
  });

  if (deps.storage) {
    const orderPrefix = buildOrderRootPrefix(deps.storage.rootPrefix, shop.id, updated.id);
    const job = await deps.cleanup.enqueueCleanupJobIdempotent({
      shopId: shop.id,
      orderId: updated.id,
      orderPrefix,
      runAt: deps.now,
    });
    try {
      const scoped = await deps.orders.findOrderByIdScoped(shop.id, updated.id);
      let allEmpty = true;
      for (const file of scoped?.files ?? []) {
        if (!file.stagingKey) continue;
        const staged = await deps.storage.deleteOrderAsset({ key: file.stagingKey });
        if (!staged.verifiedEmpty) allEmpty = false;
      }
      const purged = await deps.storage.deleteOrderAssetsByPrefix({ orderPrefix });
      if (allEmpty && purged.verifiedEmpty) {
        await deps.layouts?.deleteByOrderScoped(shop.id, updated.id);
        await deps.cleanup.markCleanupVerified(job.id, updated.id, deps.now);
      }
    } catch {
      // Transient storage errors fall back cleanly to the immediately due CleanupJob.
    }
  }

  const latestScoped = await deps.orders.findOrderByIdScoped(shop.id, updated.id);
  const latestOrder = latestScoped?.order ?? updated;
  const latestTracked = await deps.orders.findOrderByTrackingTokenHash(tokenHash);
  deps.onOrderEvent?.({
    type: 'order.updated',
    shopId: shop.id,
    order: toOperatorOrderSummaryDto(latestOrder, latestScoped?.files.length ?? tracked.filesCount),
  });
  return toPublicOrderTrackingDto(shop.name, shop.slug, latestTracked ?? tracked);
}
