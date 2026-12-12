import {
  computeOrderExpiryFromCompletion,
  FILE_UPLOAD_POLICY,
  isExtensionMatchingMimeType,
  type CreateOrderResponse,
  type PublicOrderTrackingDto,
} from '@printdesk/contracts';
import {
  buildTemporaryUploadKey,
  extractTemporaryUploadOrderId,
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  createValidationError,
  decryptOpaqueSecret,
  encryptOpaqueSecret,
  generateOpaqueToken,
  hashOpaqueToken,
  type ExpectedUploadFileInput,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderStorageAdapter,
  type PublicTrackedOrderRecord,
  type UploadSessionRecord,
} from '@printdesk/server-core';
import { verifyFileMagicHeader } from './fileSignature.js';

export interface VerifiedStagingFile {
  expected: ExpectedUploadFileInput;
  sizeBytes: number;
  eTag: string | null;
  versionId: string | null;
}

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
  if (session.status !== 'COMPLETED' || !existingOrder) {
    return null;
  }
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

/**
 * Verifies every expected staging object against S3 metadata, bounds, MIME rules, and magic bytes.
 */
export async function verifyStagingFilesForOrder(
  storage: OrderStorageAdapter,
  session: UploadSessionRecord,
): Promise<VerifiedStagingFile[]> {
  const verified: VerifiedStagingFile[] = [];
  let totalBytes = 0;

  for (const expected of session.expectedFiles) {
    const stagingOrderId = extractTemporaryUploadOrderId(
      storage.rootPrefix,
      session.shopId,
      expected.stagingKey,
      expected.uploadId,
    );
    if (
      !stagingOrderId ||
      buildTemporaryUploadKey(
        storage.rootPrefix,
        session.shopId,
        stagingOrderId,
        expected.uploadId,
      ) !== expected.stagingKey
    ) {
      throw createForbiddenError('Invalid staging key for shop upload session');
    }
    if (!isExtensionMatchingMimeType(expected.extension, expected.mimeType)) {
      throw createValidationError('File MIME type does not match its extension');
    }

    const head = await storage.headOrderAsset({ key: expected.stagingKey });
    if (!head.exists || head.size === null) {
      throw createNotFoundError(
        `Uploaded file "${expected.originalFilename}" was not found in temporary storage`,
      );
    }
    if (head.size < FILE_UPLOAD_POLICY.minBytes) {
      throw createValidationError(`Uploaded file "${expected.originalFilename}" is empty`);
    }
    if (head.size > FILE_UPLOAD_POLICY.maxFileSizeBytes) {
      throw createValidationError(
        `Uploaded file "${expected.originalFilename}" exceeds the 50 MB limit`,
      );
    }

    totalBytes += head.size;
    if (totalBytes > FILE_UPLOAD_POLICY.maxTotalOrderBytes) {
      throw createValidationError('Combined order size exceeds the 150 MB limit');
    }

    const headerBytes = await storage.readStagingHeaderBytes({ key: expected.stagingKey });
    const sig = verifyFileMagicHeader(headerBytes, expected.extension);
    if (!sig.valid) {
      throw createValidationError(sig.reason ?? 'Unsupported or corrupted file header');
    }

    verified.push({
      expected,
      sizeBytes: head.size,
      eTag: head.eTag,
      versionId: head.versionId,
    });
  }

  return verified;
}

/**
 * Verifies expiry and CLEAN malware scan state before any operator file preview or download.
 */
export async function assertOrderFileCleanAndUnexpired(
  orders: MongoOrderPersistence['orders'],
  shopId: string,
  orderId: string,
  fileId: string,
  now: Date,
): Promise<OrderFileRecord> {
  const scopedOrder = await orders.findOrderByIdScoped(shopId, orderId);
  if (!scopedOrder) {
    throw createNotFoundError('Order not found');
  }
  if (now >= scopedOrder.order.expiresAt) {
    throw createForbiddenError('Order files have expired and are no longer accessible');
  }
  const file = scopedOrder.files.find((item) => item.id === fileId);
  if (!file) {
    throw createNotFoundError('Order file not found');
  }
  if (file.scanStatus !== 'CLEAN') {
    throw createForbiddenError('File cannot be accessed before security verification succeeds');
  }
  return file;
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

export async function createOrLoadCommittedOrder(
  orders: MongoOrderPersistence['orders'],
  storage: OrderStorageAdapter,
  lockedSession: UploadSessionRecord,
  trackingTokenHash: string,
  now: Date,
) {
  const existing = await orders.findOrderByUploadSessionId(lockedSession.shopId, lockedSession.id);
  if (existing) {
    return existing;
  }
  const verifiedFiles = await verifyStagingFilesForOrder(storage, lockedSession);
  const orderNumber = await orders.allocateOrderNumber(lockedSession.shopId);
  const expiresAt = computeOrderExpiryFromCompletion(now, lockedSession.expiryHours);
  return orders.createOrderWithFiles({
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
}
