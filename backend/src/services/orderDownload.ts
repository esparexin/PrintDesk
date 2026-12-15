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
  type VerifiedShopActor,
} from './orderVerification.js';

export interface OpenOrderFileDownloadInput {
  shopId: string;
  orderId: string;
  fileId: string;
  actorUserId: string;
  fallbackRole?: UserRole;
  verifiedActor?: VerifiedShopActor;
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

function createFileAuditRecorder(input: {
  authRepos?: Pick<AuthRepositories, 'recordAudit'> | undefined;
  shopId: string;
  actorUserId?: string | undefined;
  actorRole: UserRole | null;
  orderId: string;
  fileId: string;
  deniedAction: string;
}) {
  const record = (action: string) =>
    input.authRepos?.recordAudit({
      shopId: input.shopId,
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole,
      orderId: input.orderId,
      fileId: input.fileId,
      action,
      targetType: 'ORDER_FILE',
      targetId: input.fileId,
    });

  return {
    record,
    async deny(error: unknown): Promise<never> {
      await record(input.deniedAction);
      throw error;
    },
  };
}

async function authorizeShopFileAccess(input: {
  shopId: string;
  orderId: string;
  fileId: string;
  actorUserId?: string | undefined;
  fallbackRole?: UserRole | undefined;
  verifiedActor?: VerifiedShopActor | undefined;
  authRepos?: Pick<AuthRepositories, 'findUserById' | 'recordAudit'> | undefined;
  shopRepos?: Pick<ShopRepositories, 'findShopById' | 'findMembership'> | undefined;
  deniedAction: string;
  deniedMessage: string;
}) {
  const actor = input.actorUserId
    ? await resolveActiveShopMembership({
        shopId: input.shopId,
        actorUserId: input.actorUserId,
        fallbackRole: input.fallbackRole,
        verifiedActor: input.verifiedActor,
        authRepos: input.authRepos,
        shopRepos: input.shopRepos,
      })
    : { isActiveUser: false, hasActiveMembership: false, role: null };

  const audit = createFileAuditRecorder({
    authRepos: input.authRepos,
    shopId: input.shopId,
    actorUserId: input.actorUserId,
    actorRole: actor.role,
    orderId: input.orderId,
    fileId: input.fileId,
    deniedAction: input.deniedAction,
  });

  if (
    !input.actorUserId ||
    !actor.isActiveUser ||
    !actor.hasActiveMembership ||
    !canRolePerform(actor.role, 'canOperateOrders')
  ) {
    return audit.deny(createForbiddenError(input.deniedMessage));
  }
  return { actor, audit };
}

function isInitialStreamRead(rangeHeader?: string): boolean {
  if (!rangeHeader) return true;
  return /^bytes=0-/i.test(rangeHeader.trim());
}

/**
 * Authorizes an active shop OWNER/OPERATOR and opens a non-cached S3 attachment stream
 * using the canonical V1 download policy and complete security audit trail.
 */
export async function executeAuthorizedOrderFileDownload(
  input: OpenOrderFileDownloadInput,
): Promise<OrderFileDownloadStreamResult> {
  const { actor, audit } = await authorizeShopFileAccess({
    ...input,
    deniedAction: 'ORDER_FILE_DOWNLOAD_DENIED',
    deniedMessage: 'Active shop membership is required for file download',
  });
  const { isActiveUser, hasActiveMembership, role: resolvedRole } = actor;

  const scopedOrder = await input.orders.findOrderByIdScoped(input.shopId, input.orderId);
  if (!scopedOrder) return audit.deny(createNotFoundError('Print request not found'));
  const file = scopedOrder.files.find((item) => item.id === input.fileId);
  if (!file) return audit.deny(createNotFoundError('Order file not found'));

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
    return audit.deny(createForbiddenError(reason));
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
    await audit.record('ORDER_FILE_DOWNLOAD_AUTHORIZED');
    return { file, stream, actorUserId: input.actorUserId, actorRole: resolvedRole };
  } catch (error) {
    await audit.record('ORDER_FILE_DOWNLOAD_STREAM_FAILED');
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
  verifiedActor?: VerifiedShopActor | undefined;
  orders: MongoOrderPersistence['orders'];
  storage: OrderStorageAdapter | null;
  authRepos?: Pick<AuthRepositories, 'findUserById' | 'recordAudit'> | undefined;
  shopRepos?: Pick<ShopRepositories, 'findShopById' | 'findMembership'> | undefined;
  now: Date;
}): Promise<{ file: OrderFileRecord; stream: S3AssetStreamResult }> {
  const { audit } = await authorizeShopFileAccess({
    ...input,
    deniedAction: 'ORDER_FILE_STREAM_DENIED',
    deniedMessage: 'Active shop membership is required for file access',
  });

  const foundOrder = await input.orders.findOrderByIdScoped(input.shopId, input.orderId);
  if (!foundOrder) {
    return audit.deny(createNotFoundError('Print request not found'));
  }

  let file: OrderFileRecord;
  try {
    file = await assertOrderFileReadyAndUnexpired(
      input.orders,
      input.shopId,
      input.orderId,
      input.fileId,
      input.now,
      foundOrder,
    );
  } catch (error) {
    return audit.deny(error);
  }

  if (!file.storageKey) {
    return audit.deny(createForbiddenError('File is still being finalized for secure access'));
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
  if (isInitialStreamRead(input.rangeHeader)) {
    await audit.record('ORDER_FILE_STREAM_OPENED');
  }
  return { file, stream };
}
