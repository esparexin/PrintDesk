import {
  isAssetReadyForAccess,
  isOrderFileDownloadAuthorized,
  sanitizeDownloadFilename,
  type UserRole,
} from '@printdesk/contracts';
import {
  createForbiddenError,
  createNotFoundError,
  createServiceUnavailableError,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderStorageAdapter,
  type S3AssetStreamResult,
} from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';

export interface OpenOrderFileDownloadInput {
  shopId: string;
  orderId: string;
  fileId: string;
  actorUserId: string;
  fallbackRole?: UserRole;
  orders: MongoOrderPersistence['orders'];
  storage: OrderStorageAdapter | null;
  authRepos?: Pick<AuthRepositories, 'findUserById' | 'recordAudit'>;
  shopRepos?: Pick<ShopRepositories, 'findShopById' | 'findMembership'>;
  now: Date;
}

export interface OrderFileDownloadStreamResult {
  file: OrderFileRecord;
  stream: S3AssetStreamResult;
  actorUserId: string;
  actorRole: UserRole | null;
}

/** Builds safe inline or attachment Content-Disposition header using sanitized customer filename. */
export function buildOrderContentDisposition(
  dispositionType: 'inline' | 'attachment',
  originalFilename: string,
): string {
  const safeName = sanitizeDownloadFilename(originalFilename);
  const asciiFallback = safeName.replace(/[^\x20-\x7e]/g, '_');
  return `${dispositionType}; filename="${asciiFallback || 'document'}"; filename*=UTF-8''${encodeURIComponent(safeName)}`;
}

/**
 * Authorizes an active shop OWNER/OPERATOR and opens a non-cached S3 attachment stream
 * using the canonical V1 download policy and complete security audit trail.
 */
export async function executeAuthorizedOrderFileDownload(
  input: OpenOrderFileDownloadInput,
): Promise<OrderFileDownloadStreamResult> {
  let isActiveUser = true;
  let hasActiveMembership = Boolean(input.fallbackRole);
  let resolvedRole: UserRole | null = input.fallbackRole ?? null;
  if (input.authRepos && input.shopRepos) {
    const [user, shop, membership] = await Promise.all([
      input.authRepos.findUserById(input.actorUserId),
      input.shopRepos.findShopById(input.shopId),
      input.shopRepos.findMembership(input.shopId, input.actorUserId),
    ]);
    isActiveUser = Boolean(user?.isActive);
    hasActiveMembership = Boolean(shop?.isActive && membership?.isActive);
    resolvedRole = membership?.isActive ? membership.role : null;
  }

  const recordAudit = (action: string) =>
    input.authRepos?.recordAudit({
      shopId: input.shopId,
      actorUserId: input.actorUserId,
      actorRole: resolvedRole,
      orderId: input.orderId,
      fileId: input.fileId,
      action,
      targetType: 'ORDER_FILE',
      targetId: input.fileId,
    });

  const deny = async (error: Error): Promise<never> => {
    await recordAudit('ORDER_FILE_DOWNLOAD_DENIED');
    throw error;
  };

  if (
    !isActiveUser ||
    !hasActiveMembership ||
    (resolvedRole !== 'OWNER' && resolvedRole !== 'OPERATOR')
  ) {
    return deny(createForbiddenError('Active shop membership is required for file download'));
  }

  const scopedOrder = await input.orders.findOrderByIdScoped(input.shopId, input.orderId);
  if (!scopedOrder) return deny(createNotFoundError('Print request not found'));
  const file = scopedOrder.files.find((item) => item.id === input.fileId);
  if (!file) return deny(createNotFoundError('Order file not found'));

  const allowed = isOrderFileDownloadAuthorized({
    order: scopedOrder.order,
    file,
    actor: { isActiveUser, hasActiveMembership, role: resolvedRole },
    nowMs: input.now.getTime(),
  });
  if (!allowed || !file.storageKey) {
    const reason =
      input.now >= scopedOrder.order.expiresAt
        ? 'Order files have expired and are no longer downloadable'
        : !isAssetReadyForAccess(file.scanStatus) || !file.storageKey
          ? 'File cannot be downloaded before security verification succeeds'
          : 'Customer has not authorized file downloading for this order';
    return deny(createForbiddenError(reason));
  }

  if (!input.storage) {
    throw createServiceUnavailableError('File storage is currently unavailable');
  }

  try {
    const stream = await input.storage.openAuthenticatedAssetStream({
      key: file.storageKey,
      scanStatus: file.scanStatus,
      expiresAt: scopedOrder.order.expiresAt,
      now: input.now,
    });
    await recordAudit('ORDER_FILE_DOWNLOAD_AUTHORIZED');
    return { file, stream, actorUserId: input.actorUserId, actorRole: resolvedRole };
  } catch (error) {
    await recordAudit('ORDER_FILE_DOWNLOAD_STREAM_FAILED');
    throw error;
  }
}
