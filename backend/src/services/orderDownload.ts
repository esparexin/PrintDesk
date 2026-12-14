import {
  canRolePerform,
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
import {
  assertOrderFileReadyAndUnexpired,
  resolveActiveShopMembership,
} from './orderVerification.js';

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
  const {
    isActiveUser,
    hasActiveMembership,
    role: resolvedRole,
  } = await resolveActiveShopMembership({
    shopId: input.shopId,
    actorUserId: input.actorUserId,
    fallbackRole: input.fallbackRole,
    authRepos: input.authRepos,
    shopRepos: input.shopRepos,
  });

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

  if (!isActiveUser || !hasActiveMembership || !canRolePerform(resolvedRole, 'canOperateOrders')) {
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

/**
 * Verifies active shop membership, order/file scoping, expiry, cleanup state, and scan readiness
 * before opening an authenticated inline preview/print stream from private S3.
 */
export async function executeAuthorizedOrderFileStream(input: {
  shopId: string;
  orderId: string;
  fileId: string;
  rangeHeader?: string | undefined;
  actorUserId?: string | undefined;
  fallbackRole?: UserRole | undefined;
  orders: MongoOrderPersistence['orders'];
  storage: OrderStorageAdapter | null;
  authRepos?: Pick<AuthRepositories, 'findUserById'> | undefined;
  shopRepos?: Pick<ShopRepositories, 'findShopById' | 'findMembership'> | undefined;
  now: Date;
}): Promise<{ file: OrderFileRecord; stream: S3AssetStreamResult }> {
  if (!input.actorUserId) {
    throw createForbiddenError('Active shop membership is required for file access');
  }
  const actor = await resolveActiveShopMembership({
    shopId: input.shopId,
    actorUserId: input.actorUserId,
    fallbackRole: input.fallbackRole,
    authRepos: input.authRepos,
    shopRepos: input.shopRepos,
  });
  if (
    !actor.isActiveUser ||
    !actor.hasActiveMembership ||
    !canRolePerform(actor.role, 'canOperateOrders')
  ) {
    throw createForbiddenError('Active shop membership is required for file access');
  }
  const foundOrder = await input.orders.findOrderByIdScoped(input.shopId, input.orderId);
  if (!foundOrder) {
    throw createNotFoundError('Print request not found');
  }
  const file = await assertOrderFileReadyAndUnexpired(
    input.orders,
    input.shopId,
    input.orderId,
    input.fileId,
    input.now,
  );
  if (!file.storageKey) {
    throw createForbiddenError('File is still being finalized for secure access');
  }
  if (!input.storage) {
    throw createServiceUnavailableError('File storage is currently unavailable');
  }
  const stream = await input.storage.openAuthenticatedAssetStream({
    key: file.storageKey,
    scanStatus: file.scanStatus,
    expiresAt: foundOrder.order.expiresAt,
    ...(input.rangeHeader ? { range: input.rangeHeader } : {}),
    now: input.now,
  });
  return { file, stream };
}
