import {
  UpdateOrderDownloadConsentSchema,
  type OperatorOrderSseEvent,
  type PublicOrderTrackingDto,
} from '@printdesk/contracts';
import {
  createConflictError,
  createNotFoundError,
  hashOpaqueToken,
  parseWithSchema,
  type MongoOrderPersistence,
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

/** Applies a customer-authorized consent change from the tracking endpoint and publishes SSE updates. */
export async function executeCustomerDownloadConsentUpdate(deps: {
  rawToken: string;
  rawInput: unknown;
  orders: MongoOrderPersistence['orders'];
  shopRepos: Pick<ShopRepositories, 'findShopById'>;
  authRepos?: Pick<AuthRepositories, 'recordAudit'>;
  onOrderEvent?: (event: OperatorOrderSseEvent) => void;
  now: Date;
}): Promise<PublicOrderTrackingDto> {
  const parsed = parseWithSchema(UpdateOrderDownloadConsentSchema, deps.rawInput);
  const { tokenHash, tracked, shop } = await resolveTrackedOrderAndShop(
    deps.rawToken,
    deps.orders,
    deps.shopRepos,
  );
  if (deps.now >= tracked.expiresAt) {
    throw createConflictError(
      'Order files have expired and download permission can no longer be changed',
    );
  }
  const updated = await deps.orders.updateOrderDownloadConsentByTrackingTokenHash(
    tokenHash,
    parsed.downloadAuthorized,
    deps.now,
  );
  if (!updated) {
    throw createConflictError(
      'Order files have expired and download permission can no longer be changed',
    );
  }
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
