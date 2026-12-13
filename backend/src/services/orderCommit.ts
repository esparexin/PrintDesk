import {
  computeOrderExpiryFromCompletion,
  isAssetReadyForAccess,
  type CreateOrderResponse,
  type PublicOrderTrackingDto,
} from '@printdesk/contracts';
import {
  createConflictError,
  decryptOpaqueSecret,
  encryptOpaqueSecret,
  generateOpaqueToken,
  hashOpaqueToken,
  promoteAndRecordVerifiedFile,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderStorageAdapter,
  type PublicTrackedOrderRecord,
  type UploadSessionRecord,
} from '@printdesk/server-core';
import { verifyStagingFilesForOrder } from './orderVerification.js';

export function buildOrderTrackingPath(trackingToken: string): string {
  return `/track/${trackingToken}`;
}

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
    filesCount: tracked.filesCount,
    files: tracked.files,
    submittedAt: tracked.submittedAt.toISOString(),
    expiresAt: tracked.expiresAt.toISOString(),
  };
}

export function tryRecoverCompletedOrderResponse(
  session: UploadSessionRecord,
  idempotencyKey: string,
  trackingTokenSecret: string,
  existingOrder: {
    order: { orderNumber: string; status: CreateOrderResponse['status']; expiresAt: Date };
    files: unknown[];
  } | null,
): CreateOrderResponse | null {
  if (session.status !== 'COMPLETED' || !existingOrder) return null;
  if (session.commitIdempotencyKey !== idempotencyKey || !session.recoveryTokenCiphertext) {
    throw createConflictError('Upload session has already been submitted');
  }
  const trackingToken = decryptOpaqueSecret(session.recoveryTokenCiphertext, trackingTokenSecret);
  if (!trackingToken) {
    throw createConflictError('Order recovery token is no longer available');
  }
  return {
    orderNumber: existingOrder.order.orderNumber,
    status: existingOrder.order.status,
    trackingToken,
    trackingPath: buildOrderTrackingPath(trackingToken),
    expiresAt: existingOrder.order.expiresAt.toISOString(),
    filesCount: existingOrder.files.length,
  };
}

export function prepareCommitTrackingSecret(
  session: UploadSessionRecord,
  trackingTokenSecret: string,
): {
  trackingToken: string;
  trackingTokenHash: string;
  cipherText: string;
  alreadyStoredCipher: boolean;
} {
  const recovered = session.recoveryTokenCiphertext
    ? decryptOpaqueSecret(session.recoveryTokenCiphertext, trackingTokenSecret)
    : null;
  if (recovered && session.recoveryTokenCiphertext) {
    return {
      trackingToken: recovered,
      trackingTokenHash: hashOpaqueToken(recovered),
      cipherText: session.recoveryTokenCiphertext,
      alreadyStoredCipher: true,
    };
  }
  const trackingToken = generateOpaqueToken(32);
  return {
    trackingToken,
    trackingTokenHash: hashOpaqueToken(trackingToken),
    cipherText: encryptOpaqueSecret(trackingToken, trackingTokenSecret),
    alreadyStoredCipher: false,
  };
}

async function promoteValidatedFiles(
  orders: MongoOrderPersistence['orders'],
  storage: OrderStorageAdapter,
  order: { expiresAt: Date },
  files: OrderFileRecord[],
  now: Date,
): Promise<OrderFileRecord[]> {
  const result: OrderFileRecord[] = [];
  for (const file of files) {
    if (isAssetReadyForAccess(file.scanStatus)) {
      result.push(file);
      continue;
    }
    const updated = await promoteAndRecordVerifiedFile({
      storage,
      orders,
      file,
      expiresAt: order.expiresAt,
      scanStatus: 'VALIDATED',
      now,
    });
    result.push(updated ?? file);
  }
  return result;
}

/**
 * Commits an idempotent customer order after staging validation and promotes files in validation-only V1 mode.
 */
export async function createOrLoadCommittedOrder(
  orders: MongoOrderPersistence['orders'],
  storage: OrderStorageAdapter,
  lockedSession: UploadSessionRecord,
  trackingTokenHash: string,
  now: Date,
  externalMalwareScanEnabled = false,
) {
  const existing = await orders.findOrderByUploadSessionId(lockedSession.shopId, lockedSession.id);
  if (existing) {
    if (externalMalwareScanEnabled) return existing;
    const files = await promoteValidatedFiles(orders, storage, existing.order, existing.files, now);
    return { order: existing.order, files };
  }
  const verifiedFiles = await verifyStagingFilesForOrder(storage, lockedSession);
  const orderNumber = await orders.allocateOrderNumber(lockedSession.shopId);
  const expiresAt = computeOrderExpiryFromCompletion(now, lockedSession.expiryHours);
  const created = await orders.createOrderWithFiles({
    shopId: lockedSession.shopId,
    uploadSessionId: lockedSession.id,
    orderNumber,
    customerName: lockedSession.customerName,
    printInstructions: lockedSession.printInstructions,
    trackingTokenHash,
    retentionHours: lockedSession.expiryHours,
    uploadCompletedAt: now,
    expiresAt,
    files: verifiedFiles.map((item) => ({
      assetId: item.expected.assetId,
      uploadId: item.expected.uploadId,
      originalFilename: item.expected.originalFilename,
      extension: item.expected.extension,
      mimeType: item.expected.mimeType,
      sizeBytes: item.sizeBytes,
      stagingKey: item.expected.stagingKey,
      eTag: item.eTag,
      versionId: item.versionId,
    })),
  });
  if (externalMalwareScanEnabled) return created;
  const files = await promoteValidatedFiles(orders, storage, created.order, created.files, now);
  return { order: created.order, files };
}
